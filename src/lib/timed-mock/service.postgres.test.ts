import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { reserveWritingQuota } from "@/lib/security/writing-quota";
import { testMockPaper } from "./test-paper";
import { changeMock, getMockReview, settleExpiredMocks, startMock } from "./service";
import { gradeMockWriting } from "./grading";
import { getUtcQuotaKey } from "@/lib/security/writing-quota-core";
import { POST as gradeStandaloneWriting } from "@/app/api/writing/grade/route";

const provider = vi.hoisted(() => vi.fn());
const standalone = vi.hoisted(() => ({ userId: "", result: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: () => prisma.user.findUnique({ where: { id: standalone.userId }, select: { id: true, role: true } }),
}));
vi.mock("@/lib/security/request-origin", () => ({ validateRequestOrigin: () => ({ valid: true }) }));
vi.mock("@/lib/writing-prompts", async importOriginal => {
  const prompts = await importOriginal<typeof import("@/lib/writing-prompts")>();
  const prompt = prompts.getWritingPromptBySlug("machines-at-home");
  return {
    ...prompts, getWritingPromptBySlug: (slug: string) => slug === "integration-writing" && prompt
      ? { ...prompt, slug } : prompts.getWritingPromptBySlug(slug),
  };
});
vi.mock("@/lib/ai/writing-grader", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/ai/writing-grader")>(),
  getWritingGlobalDailyLimit: () => 100,
  isWritingGraderEnabled: () => true,
  requestWritingJson: provider,
  gradeEssay: standalone.result,
}));

describe.skipIf(process.env.TIMED_MOCK_INTEGRATION !== "1")("timed mock on isolated PostgreSQL", () => {
  const slug = "synthetic-timed-mock";
  const users = ["mock-user", "mock-stranger", "mock-quota", "mock-stale", "mock-admin"];
  const admin = users[4];
  let contestId = "";

  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL ?? "");
    if (db.hostname !== "127.0.0.1" || db.pathname !== "/englishphile_hsg_mock_test") throw new Error("Expected disposable mock database");
    vi.stubEnv("TIMED_MOCK_ENABLED", "1");
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "0");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("TIMED_MOCK_TEST_SLUGS", slug);
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await prisma.user.createMany({ data: users.map(id => ({
      id, displayName: id, email: `${id}@example.invalid`, passwordHash: "synthetic",
      role: id === admin ? "ADMIN" : "STUDENT",
    })) });
    const paper = testMockPaper();
    const choice = paper.sections.at(-1)!.questions[2];
    if (choice.type !== "writing") throw Error("Missing integration Writing task");
    choice.choices[1].rubric = [
      { id: "content", label: "Phát triển ý", max: 23, anchors: "Assess the relevance and development of the response." },
      { id: "grammar-accuracy", label: "Ngữ pháp & độ chính xác", max: 7, anchors: "Assess grammar and accuracy." },
    ];
    const contest = await prisma.contest.create({ data: {
      slug, title: "Đề thử kỹ thuật", durationMinutes: 150, contestType: "PAST_EXAM", status: "ENDED",
      timedMockPaper: { create: { paper: paper as Prisma.InputJsonValue } },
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
        summary: "Lá thư đã nêu mục đích.",
        criteria: { content: { score, comment: "Cần nói rõ thời gian mượn." } },
        requirements: { response: { status: "partial", comment: "Mục đích đã rõ." } },
        strengths: [], annotations: [{ kind: "improve", criterionId: "content", evidence: { paragraphId: 2, excerpt: "use the garden" },
          reason: "Nêu rõ hoạt động sẽ tổ chức tại vườn.", revision: "hold weekly reading sessions in the garden" }],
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

  it("persists the calibrated grammar score and matching Writing total after discarding a fabricated note", async () => {
    vi.stubEnv("WRITING_GRADER_V2_ENABLED", "1");
    try {
      const learner = users[1];
      const run = await startMock(slug, learner);
      const text = "Students wants a garden. They has enough space. It is an good place. " +
        "They can grow vegetables beside the school and share them with the local community. ".repeat(9);
      await changeMock(slug, run.id, learner, { operation: "save", revision: 0, changes: { "long-task": { choice: "essay", text } } });
      await changeMock(slug, run.id, learner, { operation: "submit" });
      provider.mockResolvedValueOnce({ model: "test-model", value: { criteria: { "long-task:essay": {
        annotations: [
          { kind: "error", criterionId: "grammar-accuracy", evidence: { paragraphId: 1, excerpt: "a fabricated quote" },
            reason: "Cụm này không có trong bài.", revision: "a correct phrase" },
          { kind: "error", criterionId: "grammar-accuracy", evidence: { paragraphId: 1, excerpt: "Students wants" },
            reason: "Chủ ngữ số nhiều nên dùng want.", revision: "Students want" },
          { kind: "error", criterionId: "grammar-accuracy", evidence: { paragraphId: 1, excerpt: "They has" },
            reason: "Sau they dùng have.", revision: "They have" },
          { kind: "error", criterionId: "grammar-accuracy", evidence: { paragraphId: 1, excerpt: "an good place" },
            reason: "Good bắt đầu bằng phụ âm nên dùng a.", revision: "a good place" },
        ],
        criteria: {
          content: { score: 20, comment: "Bài nêu được lợi ích của việc làm vườn." },
          "grammar-accuracy": { score: 7.03, comment: "Cần kiểm tra hòa hợp chủ vị và mạo từ." },
        },
        summary: "Cần sửa động từ theo chủ ngữ và chọn đúng mạo từ.",
        requirements: { response: { status: "met", comment: "Bài nêu lý do chăm sóc vườn trường." } },
        strengths: [], revisionPlan: ["Rà lại động từ và mạo từ."],
      } } } });
      const graded = await gradeMockWriting(slug, run.id, learner);
      expect(graded.result).toMatchObject({ total: 25, pending: null });
      const saved = await prisma.timedMockAttempt.findUniqueOrThrow({ where: { id: run.id } });
      expect(saved.result).toMatchObject({ total: 25, writing: [{
        criteria: [{ id: "content", score: 20 }, { id: "grammar-accuracy", score: 5 }],
        feedback: { data: { criteria: { "grammar-accuracy": { score: 5 } } } },
      }] });
      expect((await getMockReview(slug, run.id, learner))?.items["long-task"]).toMatchObject({
        points: 25, status: "graded", feedback: { annotations: [expect.anything(), expect.anything(), expect.anything()] },
      });
    } finally {
      vi.stubEnv("WRITING_GRADER_V2_ENABLED", "0");
    }
  });

  it("lets a stored Admin submit, grade, and regrade without consuming any Writing buckets or slots", async () => {
    const buckets = () => prisma.rateLimitBucket.findMany({
      where: { action: { startsWith: "writing-grade" } }, orderBy: [{ action: "asc" }, { subject: "asc" }],
    });
    const before = await buckets();
    const count = await prisma.writingQuotaReservation.count();
    const run = await startMock(slug, admin);
    await changeMock(slug, run.id, admin, { operation: "save", revision: 0, changes: { letter: { text: "Dear teacher, may we borrow the reading room?", choice: "" } } });
    await changeMock(slug, run.id, admin, { operation: "submit" });
    provider.mockResolvedValueOnce({ value: { criteria: { letter: { content: 14 } } } });
    expect(await gradeMockWriting(slug, run.id, admin)).toMatchObject({ result: { total: 14, pending: null } });
    provider.mockResolvedValueOnce({ value: { criteria: { letter: { content: 18 } } } });
    expect(await gradeMockWriting(slug, run.id, admin, true)).toMatchObject({ result: { total: 18, pending: null } });
    provider.mockRejectedValueOnce(new Error("synthetic provider failure"));
    await expect(gradeMockWriting(slug, run.id, admin, true)).rejects.toMatchObject({ status: 503 });
    expect(await changeMock(slug, run.id, admin, { operation: "read" })).toMatchObject({ result: { total: 18 } });
    expect((await startMock(slug, admin)).id).not.toBe(run.id);

    const learner = await startMock(slug, users[1]);
    await changeMock(slug, learner.id, users[1], { operation: "submit" });
    await expect(gradeMockWriting(slug, learner.id, users[1], true)).rejects.toMatchObject({ status: 403 });
    expect(await buckets()).toEqual(before);
    expect(await prisma.writingQuotaReservation.count()).toBe(count);
  });

  it("persists standalone Admin grades directly while an exhausted learner stays blocked", async () => {
    const request = () => new Request("http://localhost/api/writing/grade", {
      method: "POST", body: JSON.stringify({
        promptSlug: "integration-writing", targetWordCount: "250-300",
        essayText: "Machines reduce repetitive household work and give families extra time together. ".repeat(12),
      }),
    });
    standalone.result.mockResolvedValue({ totalScore: 20, maxScore: 30, model: "synthetic-writing-model" });
    const buckets = () => prisma.rateLimitBucket.findMany({
      where: { action: { startsWith: "writing-grade" } }, orderBy: [{ action: "asc" }, { subject: "asc" }],
    });
    const before = await buckets();
    const quotaBefore = await prisma.writingQuotaReservation.count();
    standalone.userId = admin;
    for (let index = 0; index < 3; index++) expect((await gradeStandaloneWriting(request())).status).toBe(200);
    expect(await prisma.writingSubmission.count({ where: { userId: admin, promptSlug: "integration-writing" } })).toBe(3);
    expect(await prisma.writingQuotaReservation.count()).toBe(quotaBefore);
    expect(await buckets()).toEqual(before);
    standalone.userId = users[2];
    expect((await gradeStandaloneWriting(request())).status).toBe(429);
    expect(standalone.result).toHaveBeenCalledTimes(3);
  });
});
