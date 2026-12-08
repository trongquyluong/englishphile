import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { reserveWritingQuota } from "@/lib/security/writing-quota";
import { testMockPaper } from "./test-paper";
import { changeMock, getMockReview, settleExpiredMocks, startMock } from "./service";
import { gradeMockWriting } from "./grading";
import { getUtcQuotaKey } from "@/lib/security/writing-quota-core";

const provider = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/writing-grader", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/ai/writing-grader")>(),
  getWritingGlobalDailyLimit: () => 100,
  isWritingGraderEnabled: () => true,
  requestWritingJson: provider,
}));

describe.skipIf(process.env.TIMED_MOCK_INTEGRATION !== "1")("timed mock on isolated PostgreSQL", () => {
  const slug = "synthetic-timed-mock";
  const users = ["mock-user", "mock-stranger", "mock-quota", "mock-stale"];
  let contestId = "";

  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL ?? "");
    if (db.hostname !== "127.0.0.1" || db.pathname !== "/englishphile_hsg_mock_test") throw new Error("Expected disposable mock database");
    vi.stubEnv("TIMED_MOCK_ENABLED", "1");
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "0");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("TIMED_MOCK_TEST_SLUGS", slug);
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await prisma.user.createMany({ data: users.map(id => ({ id, displayName: id, email: `${id}@example.invalid`, passwordHash: "synthetic" })) });
    const contest = await prisma.contest.create({ data: {
      slug, title: "Đề thử kỹ thuật", durationMinutes: 150, contestType: "PAST_EXAM", status: "ENDED",
      timedMockPaper: { create: { paper: testMockPaper() as Prisma.InputJsonValue } },
    } });
    contestId = contest.id;
  });

  afterAll(async () => {
    if (contestId) {
      await prisma.user.deleteMany({ where: { id: { in: users } } });
      await prisma.contest.delete({ where: { id: contestId } });
    }
    vi.unstubAllEnvs();
    await prisma.$disconnect();
  });

  it("resumes the same row across concurrent starts, retries autosave and finalizes the saved deadline while the learner is offline", async () => {
    const [first, second] = await Promise.all([startMock(slug, users[0]), startMock(slug, users[0])]);
    expect(first.id).toBe(second.id);
    expect(first.deadline).toBe(second.deadline);
    expect(await getMockReview(slug, first.id, users[0])).toBeNull();
    const stored = await prisma.timedMockAttempt.findUniqueOrThrow({ where: { id: first.id } });
    expect(stored.deadline.getTime() - stored.startedAt.getTime()).toBe(150 * 60_000);
    const save = { operation: "save" as const, revision: first.revision, changes: {
      "reading-a": "blue", "listen-q-0": "sky blue", correction: { mistake: "is", correction: "are", line: "2" },
    } };
    expect(await changeMock(slug, first.id, users[0], save)).toMatchObject({ revision: 1, answers: save.changes });
    expect(await changeMock(slug, first.id, users[0], save)).toMatchObject({ revision: 1 });
    await expect(changeMock(slug, first.id, users[0], { ...save, changes: { "reading-a": "green" } })).rejects.toMatchObject({ status: 409 });
    await expect(changeMock(slug, first.id, users[1], { operation: "read" })).rejects.toMatchObject({ status: 404 });
    const deadline = new Date(Date.now() - 5_000);
    await prisma.timedMockAttempt.update({ where: { id: first.id }, data: { startedAt: new Date(deadline.getTime() - 150 * 60_000), deadline } });
    expect(await settleExpiredMocks()).toBe(1);
    expect(await getMockReview(slug, first.id, users[1])).toBeNull();
    expect(await getMockReview(slug, first.id, users[0])).toMatchObject({
      items: { "reading-a": { status: "correct", points: 30, answer: "blue" } },
    });
    expect(await changeMock(slug, first.id, users[0], { ...save, revision: 1, changes: { "reading-a": "late" } }))
      .toMatchObject({ revision: 1, submittedAt: deadline.toISOString(), result: { total: 80, max: 200 } });
  });

  it("stores a single submission and charges one shared quota despite two essays, provider failure and retries", async () => {
    const run = await startMock(slug, users[0]);
    await changeMock(slug, run.id, users[0], { operation: "save", revision: 0, changes: {
      letter: { text: "A letter to the teacher about the garden.", choice: "" },
      "long-task": { text: "In the garden, a visitor asked about the flowers.", choice: "story" },
    } });
    const [a, b] = await Promise.all([changeMock(slug, run.id, users[0], { operation: "submit" }),
      changeMock(slug, run.id, users[0], { operation: "submit" })]);
    expect(a.submittedAt).toBe(b.submittedAt);
    expect(a.result).toMatchObject({ pending: "waiting", total: null });
    provider.mockRejectedValueOnce(new Error("synthetic provider failure"));
    expect(await gradeMockWriting(slug, run.id, users[0])).toMatchObject({ result: { pending: "provider", total: null } });
    provider.mockResolvedValue({ value: { criteria: { letter: { content: 15 }, "long-task": { content: 25 } } } });
    await Promise.all([gradeMockWriting(slug, run.id, users[0]), gradeMockWriting(slug, run.id, users[0])]);
    expect(await getMockReview(slug, run.id, users[0])).toMatchObject({
      items: {
        letter: { status: "graded", points: 15, answer: { text: "A letter to the teacher about the garden." } },
        "long-task": { status: "graded", points: 25, answer: { choice: "story" } },
      },
    });
    expect(provider).toHaveBeenCalledTimes(2);
    expect(await prisma.writingQuotaReservation.count({ where: { userId: users[0] } })).toBe(1);
    expect(await changeMock(slug, run.id, users[0], { operation: "read" })).toMatchObject({ result: { total: 40, pending: null } });
  });

  it("rejects a late provider result after claim expiry and keeps one reservation with versioned feedback", async () => {
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "1");
    const run = await startMock(slug, users[3]);
    await changeMock(slug, run.id, users[3], { operation: "save", revision: 0, changes: {
      letter: { text: "Dear Principal,\nCould we use the garden for a reading club?", choice: "" },
    } });
    const callsBefore = provider.mock.calls.length;
    await gradeMockWriting(slug, run.id, users[3]);
    expect(provider).toHaveBeenCalledTimes(callsBefore);
    await changeMock(slug, run.id, users[3], { operation: "submit" });
    const reply = (score: number) => ({
      model: "test-model",
      value: { criteria: { letter: {
        optionId: "", summary: "Lá thư đã nêu mục đích.",
        criteria: { content: { score, comment: "Cần nói rõ thời gian mượn." } },
        requirements: { response: { status: "partial", comment: "Mục đích đã rõ." } },
        strengths: [], annotations: [],
        revisionPlan: ["Thêm giờ bắt đầu câu lạc bộ."],
      } } },
    });
    let release!: (output: ReturnType<typeof reply>) => void;
    let started!: () => void;
    const providerStarted = new Promise<void>(resolve => { started = resolve; });
    provider.mockImplementationOnce(() => new Promise(resolve => { release = resolve; started(); }));
    const late = gradeMockWriting(slug, run.id, users[3]);
    await providerStarted;
    const running = await gradeMockWriting(slug, run.id, users[3]);
    expect(running).toMatchObject({ grading: true, result: { total: null } });
    expect(provider).toHaveBeenCalledTimes(callsBefore + 1);
    await prisma.timedMockAttempt.update({ where: { id: run.id }, data: { gradingUntil: new Date(0) } });
    provider.mockResolvedValueOnce(reply(17));
    await expect(gradeMockWriting(slug, run.id, users[3])).resolves.toMatchObject({
      result: { total: 17, pending: null }, writing: [{ summary: "Lá thư đã nêu mục đích." }, expect.anything()],
    });
    release(reply(6));
    await expect(late).resolves.toMatchObject({ result: { total: 17 } });
    const reloaded = await getMockReview(slug, run.id, users[3]);
    expect(reloaded?.items.letter).toMatchObject({ points: 17, feedback: { wordCount: 11 } });
    expect(await getMockReview(slug, run.id, users[0])).toBeNull();
    expect(await getMockReview("hsg-tieng-anh-9-ha-noi-2025-2026", run.id, users[3])).toBeNull();
    expect(await prisma.writingQuotaReservation.count({ where: { userId: users[3] } })).toBe(1);
    expect(provider).toHaveBeenCalledTimes(callsBefore + 2);
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "0");
  });

  it("keeps the submission and shows pending when the existing Writing quota is exhausted", async () => {
    const bucket = () => prisma.rateLimitBucket.findFirst({
      where: { action: "writing-grade-daily-global", subject: getUtcQuotaKey(new Date()) }, select: { count: true },
    });
    const before = await bucket();
    await reserveWritingQuota(users[2]);
    await reserveWritingQuota(users[2]);
    const run = await startMock(slug, users[2]);
    await changeMock(slug, run.id, users[2], { operation: "save", revision: 0, changes: { letter: { text: "Dear teacher...", choice: "" } } });
    await changeMock(slug, run.id, users[2], { operation: "submit" });
    expect(await gradeMockWriting(slug, run.id, users[2])).toMatchObject({ result: { total: null, pending: "quota" } });
    expect(await prisma.writingQuotaReservation.count({ where: { userId: users[2] } })).toBe(2);
    expect(await bucket()).toEqual(before);
    expect(await prisma.timedMockAttempt.findUnique({ where: { id: run.id } })).toMatchObject({ answers: { letter: { text: "Dear teacher..." } } });
  });
});
