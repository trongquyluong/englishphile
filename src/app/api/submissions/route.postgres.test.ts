import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = process.env.RUN_SUBMISSION_POSTGRES_INTEGRATION === "1";
const identity = vi.hoisted(() => ({ userId: "" }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ id: identity.userId, role: "STUDENT" }) }));
vi.mock("@/lib/security/request-origin", () => ({ validateRequestOrigin: async () => ({ valid: true }), getOriginErrorMessage: () => "invalid" }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: async () => ({ status: "allowed" }), RATE_LIMITS: { SUBMISSION: () => ({}) } }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => process.env.AUTH_SECRET! }));

describe.skipIf(!enabled)("single-problem submission on disposable PostgreSQL", () => {
  let db: typeof import("@/lib/prisma").prisma;
  let post: typeof import("@/app/api/submissions/route").POST;
  let version: typeof import("@/lib/question-set-version").practiceQuestionSetVersion;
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
    ({ practiceQuestionSetVersion: version } = await import("@/lib/question-set-version"));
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
  it("persists the rendered revision and keeps edited or archived material out of owned history and analytics", async () => {
    const { GET } = await import("@/app/api/submissions/[id]/route");
    const { getRecentStudentSubmissions, getStudentOverview, getStudentTopicStats, getStudentWrongQuestionStats } =
      await import("@/lib/analytics/student");
    const fixtureId = randomUUID();
    const topic = await db.topic.create({ data: { name: "Published topic", slug: fixtureId } });
    const problem = await db.problem.create({ data: {
      title: "Published title", slug: fixtureId, skillType: "READING", questionType: "READING_MCQ",
      difficulty: "B2", statement: "Synthetic", contentStatus: "PUBLISHED",
      problemTopics: { create: { topicId: topic.id } },
      questions: { create: {
        type: "READING_MCQ", skillType: "READING", difficulty: "B2", prompt: "Original prompt",
        options: [{ id: "A", text: "Original key" }, { id: "B", text: "Original choice" }],
        answer: { correctOptionId: "A" }, explanation: "Original explanation", contentStatus: "PUBLISHED",
      } },
    }, include: { questions: true } });
    const question = problem.questions[0];
    const sent = { problemId: problem.id, questionSetVersion: version(problem.questions, process.env.AUTH_SECRET!), answers: { [question.id]: "B" }, attemptId: randomUUID() };
    const submit = (input = sent) => post(new Request("http://localhost/api/submissions", {
      method: "POST", body: JSON.stringify(input),
    }));
    const reply = await submit();
    expect(reply.status).toBe(200);
    const original = await reply.json();
    const record = await db.submissionAnswer.findFirstOrThrow({ where: { submissionId: original.submissionId } });
    expect(record.reviewSnapshot).toMatchObject({ revision: question.reviewRevision, explanation: "Original explanation" });
    const current = async () => (await getStudentWrongQuestionStats(identity.userId, 40)).find(row => row.submissionId === original.submissionId)?.current;
    expect(await current()).toMatchObject({ prompt: "Original prompt", problem: { title: "Published title" } });
    expect((await getStudentTopicStats(identity.userId)).find(row => row.topicId === topic.id)).toMatchObject({ attempted: 1, correct: 0 });

    const baseline = await getStudentOverview(identity.userId);
    await db.problem.update({ where: { id: problem.id }, data: { gymRetirementReason: "fixture" } });
    expect(await current()).toBeNull();
    await db.problem.update({ where: { id: problem.id }, data: { gymRetirementReason: null, contentStatus: "NEEDS_REVIEW", title: "Private title" } });
    expect(await current()).toBeNull();
    expect((await getRecentStudentSubmissions(identity.userId, 40)).find(row => row.id === original.submissionId)?.problem).toBeNull();

    await db.problem.update({ where: { id: problem.id }, data: { contentStatus: "PUBLISHED", title: "Published title" } });
    const revised = await db.question.update({ where: { id: question.id }, data: {
      contentStatus: "NEEDS_REVIEW", prompt: "Private prompt", rootWord: "Private root",
      explanation: "Revised explanation", answer: { correctOptionId: "B" },
    } });
    expect(revised.reviewRevision).not.toBe(question.reviewRevision);
    expect(await current()).toBeNull();
    expect((await getStudentTopicStats(identity.userId)).some(row => row.topicId === topic.id)).toBe(false);
    expect((await getStudentOverview(identity.userId)).answerStats).toEqual(baseline.answerStats);

    await db.question.update({ where: { id: question.id }, data: { contentStatus: "PUBLISHED" } });
    expect((await submit({ ...sent, attemptId: randomUUID() })).status).toBe(409);
    await db.problem.update({ where: { id: problem.id }, data: { contentStatus: "ARCHIVED", title: "Private archive title" } });

    const reopen = (id: string) => GET(new Request("http://localhost/api/submissions/" + id), { params: Promise.resolve({ id }) });
    expect(await (await reopen(original.submissionId)).json()).toEqual(original);
    expect(await (await submit()).json()).toEqual(original);

    const legacy = await db.submission.create({ data: {
      userId: identity.userId, problemId: problem.id, mode: "SINGLE_PROBLEM", status: "WRONG_ANSWER",
      score: 0, total: 1, answers: {},
      submissionAnswers: { create: { questionId: question.id, studentAnswer: "Legacy response", isCorrect: false } },
    } });
    expect(await (await reopen(legacy.id)).json()).toMatchObject({
      score: 0, total: 1, answers: [{ studentResponse: "Legacy response", isCorrect: false, reviewUnavailable: true }], listeningTranscripts: [],
    });

    const owner = identity.userId;
    try {
      identity.userId = "synthetic-other-user";
      expect((await reopen(original.submissionId)).status).toBe(404);
    } finally {
      identity.userId = owner;
    }
  }, 30000);

  it("returns the originally saved listening transcript after an editorial change", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    try {
      const { GET } = await import("@/app/api/submissions/[id]/route");
      const metadata = { listening: {
        version: 1, partLabel: "Part 1",
        audio: { assetRef: "/media/listening/pilot-001/fixture-v1.mp3", availability: "AVAILABLE", mimeType: "audio/mpeg", byteLength: 1024, durationMs: 5000 },
        transcript: { text: "An original exchange.", languageTag: "en", availabilityPolicy: "AFTER_SUBMISSION" },
        attribution: { displayText: "Synthetic" },
        rights: { classification: "OWNED", evidenceRef: "rights:listening/fixture/v1" },
        unavailableBehavior: "BLOCK_PROBLEM",
      } };
      const problem = await db.problem.create({ data: {
        title: "Synthetic listening", slug: randomUUID(), skillType: "LISTENING", questionType: "LISTENING_MCQ", difficulty: "B2",
        statement: "Synthetic", contentStatus: "PUBLISHED",
        questions: { create: {
          type: "LISTENING_MCQ", skillType: "LISTENING", difficulty: "B2", prompt: "What did they say?",
          answer: { correctOptionId: "A" }, options: [{ id: "A", text: "First" }, { id: "B", text: "Second" }],
          metadata, contentStatus: "PUBLISHED",
        } },
      }, include: { questions: true } });
      const question = problem.questions[0];
      const request = new Request("http://localhost/api/submissions", { method: "POST", body: JSON.stringify({
        problemId: problem.id, questionSetVersion: version(problem.questions, process.env.AUTH_SECRET!), answers: { [question.id]: "A" },
      }) });
      const response = await post(request);
      expect(response.status).toBe(200);
      const saved = await response.json();
      expect(saved.listeningTranscripts).toEqual([{ partLabel: "Part 1", languageTag: "en", transcript: "An original exchange." }]);
      metadata.listening.transcript.text = "Unreleased dialogue.";
      await db.question.update({ where: { id: question.id }, data: { metadata, contentStatus: "ARCHIVED" } });
      const reopen = await GET(new Request("http://localhost/api/submissions/" + saved.submissionId), { params: Promise.resolve({ id: saved.submissionId }) });
      expect(await reopen.json()).toEqual(saved);
      vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
      expect((await GET(new Request("http://localhost/api/submissions/" + saved.submissionId), {
        params: Promise.resolve({ id: saved.submissionId }),
      })).status).toBe(404);
    } finally {
      vi.unstubAllEnvs();
    }
  }, 30000);

});
