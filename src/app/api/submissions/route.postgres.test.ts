import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = process.env.RUN_SUBMISSION_POSTGRES_INTEGRATION === "1";
const identity = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ id: identity.userId, role: "STUDENT" }) }));
vi.mock("@/lib/security/request-origin", () => ({ validateRequestOrigin: async () => ({ valid: true }), getOriginErrorMessage: () => "invalid" }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: async () => ({ status: "allowed" }), RATE_LIMITS: { SUBMISSION: () => ({}) } }));
vi.mock("@/lib/listening-transcript-review", () => ({ getPracticeListeningTranscriptReviews: async () => [] }));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => process.env.AUTH_SECRET! }));

describe.skipIf(!enabled)("single-problem submission on disposable PostgreSQL", () => {
  let db: typeof import("@/lib/prisma").prisma;
  let post: typeof import("@/app/api/submissions/route").POST;
  let version: typeof import("@/lib/question-set-version").questionSetVersion;
  let problemId: string;
  let questionId: string;
  let questionVersion: string;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (!["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname) || !/^\/englishphile_submission_test_[a-f0-9]+$/.test(url.pathname) || process.env.CONFIRM_DISPOSABLE_SUBMISSION_DATABASE !== "1") {
      throw new Error("Refusing a non-disposable PostgreSQL target");
    }
    ({ prisma: db } = await import("@/lib/prisma"));
    ({ POST: post } = await import("@/app/api/submissions/route"));
    ({ questionSetVersion: version } = await import("@/lib/question-set-version"));
    const database = await db.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    expect(database[0].name).toBe(url.pathname.slice(1));
    const suffix = randomUUID();
    const user = await db.user.create({ data: { email: `${suffix}@example.invalid`, passwordHash: "synthetic", displayName: "Synthetic" } });
    identity.userId = user.id;
    const problem = await db.problem.create({ data: {
      title: "Synthetic", slug: suffix, skillType: "READING", questionType: "READING_MCQ", difficulty: "B2", statement: "Synthetic", contentStatus: "PUBLISHED",
      questions: { create: { type: "READING_MCQ", skillType: "READING", difficulty: "B2", prompt: "Synthetic", answer: { correctOptionId: "A" }, options: [{ id: "A", text: "A" }, { id: "B", text: "B" }], contentStatus: "PUBLISHED" } },
    }, include: { questions: true } });
    problemId = problem.id;
    questionId = problem.questions[0].id;
    questionVersion = version(problem.questions, process.env.AUTH_SECRET!);
  }, 30000);
  afterAll(async () => { if (db) await db.$disconnect(); });

  it("replays a committed result after response loss and concurrent retry without duplicate writes", async () => {
    const body = { problemId, questionSetVersion: questionVersion, answers: { [questionId]: "A" }, attemptId: randomUUID() };
    const request = () => new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify(body) });
    const first = await post(request());
    expect(first.status).toBe(200);
    const original = await first.json();
    expect(original).toMatchObject({ status: "ACCEPTED", score: 1, total: 1 });
    const retried = await post(request());
    expect(retried.status).toBe(200);
    expect(await retried.json()).toEqual(original);
    expect(await db.submission.count({ where: { userId: identity.userId, problemId } })).toBe(1);

    body.attemptId = randomUUID();
    const [left, right] = await Promise.all([post(request()), post(request())]);
    expect([left.status, right.status]).toEqual([200, 200]);
    expect(await left.json()).toEqual(await right.json());
    expect(await db.submission.count({ where: { userId: identity.userId, problemId } })).toBe(2);
    const progress = await db.userProblemStatus.findUnique({ where: { userId_problemId: { userId: identity.userId, problemId } } });
    expect(progress?.attempts).toBe(2);
  }, 30000);

  it("returns 409 ATTEMPT_CONFLICT when the same attemptId is raced with modified answers", async () => {
    const sharedAttemptId = randomUUID();
    const reqA = new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId, questionSetVersion: questionVersion, answers: { [questionId]: "A" }, attemptId: sharedAttemptId }),
    });
    const reqB = new Request("http://localhost/api/submissions", {
      method: "POST",
      body: JSON.stringify({ problemId, questionSetVersion: questionVersion, answers: { [questionId]: "B" }, attemptId: sharedAttemptId }),
    });
    const beforeCount = await db.submission.count({ where: { userId: identity.userId, problemId } });
    const [resA, resB] = await Promise.all([post(reqA), post(reqB)]);
    expect([resA.status, resB.status].sort((a, b) => a - b)).toEqual([200, 409]);
    const conflictRes = resA.status === 409 ? resA : resB;
    expect(await conflictRes.json()).toMatchObject({ code: "ATTEMPT_CONFLICT" });
    expect(await db.submission.count({ where: { userId: identity.userId, problemId } })).toBe(beforeCount + 1);
  }, 30000);

  it("preserves exact score, attempts, and bestScore across concurrent distinct attempts by the same user under RepeatableRead", async () => {
    const suffix = randomUUID();
    const problem2 = await db.problem.create({
      data: {
        title: "Synthetic Multi-Question",
        slug: `multi-${suffix}`,
        skillType: "READING",
        questionType: "READING_MCQ",
        difficulty: "B2",
        statement: "Synthetic",
        contentStatus: "PUBLISHED",
        questions: {
          create: [
            { type: "READING_MCQ", skillType: "READING", difficulty: "B2", prompt: "Q1", orderIndex: 0, answer: { correctOptionId: "A" }, options: [{ id: "A", text: "A" }, { id: "B", text: "B" }], contentStatus: "PUBLISHED" },
            { type: "READING_MCQ", skillType: "READING", difficulty: "B2", prompt: "Q2", orderIndex: 1, answer: { correctOptionId: "A" }, options: [{ id: "A", text: "A" }, { id: "B", text: "B" }], contentStatus: "PUBLISHED" },
          ],
        },
      },
      include: { questions: { orderBy: { orderIndex: "asc" } } },
    });
    const [q1, q2] = problem2.questions;
    const ver2 = version(problem2.questions, process.env.AUTH_SECRET!);

    // 5 concurrent distinct attempts by the SAME user with mixed scores: 0/2, 1/2, 2/2, 0/2, 1/2
    const payloads = [
      { [q1.id]: "B", [q2.id]: "B" }, // 0.0
      { [q1.id]: "A", [q2.id]: "B" }, // 0.5
      { [q1.id]: "A", [q2.id]: "A" }, // 1.0
      { [q1.id]: "B", [q2.id]: "B" }, // 0.0
      { [q1.id]: "B", [q2.id]: "A" }, // 0.5
    ];

    const responses = await Promise.all(
      payloads.map((answers) =>
        post(
          new Request("http://localhost/api/submissions", {
            method: "POST",
            body: JSON.stringify({ problemId: problem2.id, questionSetVersion: ver2, answers, attemptId: randomUUID() }),
          }),
        ),
      ),
    );
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);

    const submissions = await db.submission.findMany({ where: { userId: identity.userId, problemId: problem2.id } });
    const answerRows = await db.submissionAnswer.count({ where: { submission: { userId: identity.userId, problemId: problem2.id } } });
    const progress = await db.userProblemStatus.findUnique({ where: { userId_problemId: { userId: identity.userId, problemId: problem2.id } } });

    expect(submissions).toHaveLength(5);
    expect(submissions.map((s) => s.score).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([0, 0, 1, 1, 2]);
    expect(answerRows).toBe(10);
    expect(progress?.attempts).toBe(5);
    expect(progress?.bestScore).toBe(1);
  }, 30000);
});
