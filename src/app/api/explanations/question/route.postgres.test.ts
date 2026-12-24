import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { requestWritingJson } from "@/lib/ai/writing-grader";
import { getQuestionExplanation } from "@/lib/explanations/cache.server";
import { explanationContent } from "@/lib/explanations/content.server";
import type { ExplanationAccess } from "@/lib/explanations/contracts";
import { toLearnerContestPractice } from "@/lib/gym/contest-projection";
import { objectiveProjectionFixture } from "@/lib/gym/contest-projection.fixture";
import { getContestPractice, getContestPracticeIndex } from "@/lib/gym/contest-projection.server";
import { saveContestPractice } from "@/lib/gym/contest-practice-history.server";
import { prisma } from "@/lib/prisma";
import type { MockPaper } from "@/lib/timed-mock/paper";
import { scoreMock } from "@/lib/timed-mock/scoring";
import { POST } from "./route";

const state = vi.hoisted(() => ({ userId: undefined as string | undefined, originValid: true }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => state.userId && { id: state.userId } }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: async () => ({ valid: state.originValid }),
  getOriginErrorMessage: () => "Yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/ai/writing-grader", () => ({
  isWritingGraderEnabled: () => true,
  requestWritingJson: vi.fn(),
}));
const provider = vi.mocked(requestWritingJson);
const value = { summary: "Dải cỏ làm dòng nước chảy chậm hơn.", takeaway: "Dùng slow down cho hành động làm chậm.", distractors: [], evidenceQuote: "fabricated passage" };
const distractors = { c: "Bài đọc tập trung vào vùng đất ngập nước, không đề cập một lịch tàu mới." };
const output = { value: { ...value, distractors }, model: "fixture-ai-model", finishReason: "stop" as const };

function call(access: ExplanationAccess, questionId: string) {
  return POST(new Request("http://127.0.0.1/api/explanations/question", {
    method: "POST", body: JSON.stringify({ access, questionId }),
  }));
}

describe.skipIf(process.env.TIMED_MOCK_INTEGRATION !== "1")("question explanation API with PostgreSQL", () => {
  const slug = "explanation-" + randomUUID();
  const fixture = objectiveProjectionFixture("THPT", slug);
  const userId = slug + "-learner";
  const otherId = slug + "-other";
  const paper = fixture.timedMockPaper!.paper as MockPaper;
  const sourceSection = paper.sections.find(section => section.id === "field-notes")!;
  const choice = sourceSection.questions[0];
  if (choice.type === "choice") choice.choices.push({ id: "c", text: "A new train timetable" });
  let contestId: string;
  let practice: NonNullable<Awaited<ReturnType<typeof getContestPractice>>>;

  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (url.hostname !== "127.0.0.1" || url.pathname !== "/englishphile_hsg_mock_test") throw new Error("Expected disposable mock database");
    vi.stubEnv("TIMED_MOCK_ENABLED", "1");
    provider.mockResolvedValue(output);
    await prisma.user.createMany({ data: [userId, otherId].map(id => ({
      id, email: id + "@example.invalid", displayName: id, passwordHash: "fixture",
    })) });
    ({ id: contestId } = await prisma.contest.create({ data: {
      slug, title: fixture.title, sourceName: fixture.sourceName, contestType: "PAST_EXAM", status: "ENDED", visibility: "PUBLIC",
      durationMinutes: 90, timedMockPaper: { create: { paper: paper as Prisma.InputJsonValue } },
    } }));
    const card = (await getContestPracticeIndex()).find(entry => entry.contestId === contestId && entry.bank === "reading")!;
    practice = (await getContestPractice(card.id))!;
  });

  afterAll(async () => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    if (url.hostname === "127.0.0.1" && url.pathname === "/englishphile_hsg_mock_test") {
      await prisma.questionExplanation.deleteMany({ where: { paperSlug: slug } });
      if (contestId) {
        await prisma.timedMockAttempt.deleteMany({ where: { contestId } });
        await prisma.contest.delete({ where: { id: contestId } });
      }
      await prisma.user.deleteMany({ where: { id: { in: [userId, otherId] } } });
    }
    vi.unstubAllEnvs();
  });

  it("requires an owned submission and a valid snapshot before cache or generation", async () => {
    const attemptId = randomUUID();
    const access = { kind: "contest", slug, attemptId } as const;
    const answers = { "field-title": "a" };
    await prisma.timedMockAttempt.create({ data: {
      id: attemptId, contestId, userId, startedAt: new Date(), deadline: new Date(Date.now() + 60_000),
      paper: paper as Prisma.InputJsonValue, answers,
    } });
    state.userId = userId;
    expect((await call(access, "field-title")).status).toBe(404);
    await prisma.timedMockAttempt.update({ where: { id: attemptId }, data: { submittedAt: new Date(), result: { paperVersion: paper.version } } });
    expect((await call(access, "field-title")).status).toBe(404);
    await prisma.timedMockAttempt.update({ where: { id: attemptId }, data: { result: scoreMock(paper, answers) } });
    state.userId = otherId;
    expect((await call(access, "field-title")).status).toBe(404);
    state.userId = userId;
    state.originValid = false;
    expect((await call(access, "field-title")).status).toBe(403);
    state.originValid = true;
    expect(provider).not.toHaveBeenCalled();
    const { paperSlug, sectionId, questionId, contentHash, locale } = explanationContent(slug, sourceSection, 0, practice.attribution)!;
    const incomplete = await prisma.questionExplanation.create({
      data: { paperSlug, sectionId, questionId, contentHash, locale, ...value, model: "fixture-incomplete" },
    });
    provider.mockResolvedValueOnce({ ...output, value: { ...value, distractors: {} } });
    expect((await call(access, "field-title")).status).toBe(503);
    expect(await prisma.questionExplanation.findUnique({ where: { id: incomplete.id }, select: { model: true } }))
      .toEqual({ model: "fixture-incomplete" });
    const response = await call(access, "field-title");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      cached: false, explanation: { distractors: [{ choiceId: "c", reason: distractors.c }] },
    });
    expect(await prisma.questionExplanation.findUnique({ where: { id: incomplete.id }, select: { model: true } }))
      .toEqual({ model: output.model });
    expect(await (await call(access, "field-title")).json()).toMatchObject({ cached: true });
    expect(provider).toHaveBeenCalledTimes(2);
  });

  it("generates once for an owned Gym submission, strips attribution and serves a cache hit to a verified guest", async () => {
    provider.mockClear();
    const learner = toLearnerContestPractice(practice);
    const guest = await saveContestPractice(undefined, practice, learner.revision, null, { "q-2": "grass" });
    const saved = await saveContestPractice(userId, practice, learner.revision, randomUUID(), { "q-2": "grass" });
    expect(JSON.stringify(learner)).not.toMatch(/examOrigin|"key":|"variants":|"explanation":/);
    expect(guest.explanationAccess?.kind).toBe("guest");
    const guestAccess = guest.explanationAccess!;
    const access = saved.explanationAccess!;
    state.userId = otherId;
    expect((await call(access, "q-2")).status).toBe(404);
    expect((await call(guestAccess, "q-2")).status).toBe(401);
    expect(provider).not.toHaveBeenCalled();
    state.userId = userId;
    const quote = "The grass slowed water that would otherwise carry soil into the stream.";
    provider.mockResolvedValueOnce({ ...output, value: { ...value, distractors: {}, evidenceQuote: quote } });
    const first = await call(access, "q-2");
    expect(first.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await first.json()).toEqual({ cached: false, explanation: { ...value, evidenceQuote: quote } });
    expect(provider).toHaveBeenCalledTimes(1);
    const prompt = provider.mock.calls[0][1];
    expect(JSON.parse(prompt)).toMatchObject({ variants: ["grass", "wider grass", "wide grass strips"] });
    for (const forbidden of [slug, fixture.title, fixture.sourceName!, "examOrigin", "2025–2026"]) {
      expect(prompt).not.toContain(forbidden);
    }
    expect(await (await call(access, "q-2")).json()).toMatchObject({ cached: true });
    expect(await (await call(guestAccess, "q-2")).json()).toMatchObject({ cached: true });
    expect(provider).toHaveBeenCalledTimes(1);
    if (guestAccess.kind !== "guest") throw new Error("Guest receipt expected");
    expect((await call({ ...guestAccess, guestReviewToken: guestAccess.guestReviewToken + "a" }, "q-2")).status).toBe(404);
  });

  it("serves changed content from a new cache row, coordinates misses and stops generation after 20", async () => {
    provider.mockClear();
    const quotaUser = slug + "-quota";
    const sourceWithEdit = { ...sourceSection, passage: sourceSection.passage + "\nA later edit." };
    const content = explanationContent(slug, sourceWithEdit, 0, practice.attribution)!;
    let finish!: (value: typeof output) => void;
    let started!: () => void;
    const providerStarted = new Promise<void>(resolve => { started = resolve; });
    provider.mockImplementationOnce(() => {
      started();
      return new Promise(resolve => { finish = resolve; });
    });
    const first = getQuestionExplanation(content, quotaUser);
    // If the cache returns early, surface the mismatch instead of hanging on the mock.
    expect(await Promise.race([first.then(result => result.status), providerStarted.then(() => "started")])).toBe("started");
    const second = await getQuestionExplanation(content, quotaUser);
    finish(output);
    expect(second.status).toBe("busy");
    expect(await first).toMatchObject({ status: "ok", cached: false, explanation: { evidenceQuote: null } });
    expect(await prisma.questionExplanation.count({ where: { paperSlug: slug, questionId: content.questionId } })).toBe(2);
    for (let index = 1; index < 20; index++) {
      const changed = explanationContent(slug, { ...sourceSection, passage: sourceSection.passage + "\nEdit " + index }, 0, practice.attribution)!;
      expect(await getQuestionExplanation(changed, quotaUser)).toMatchObject({ status: "ok", cached: false });
    }
    const overLimit = explanationContent(slug, { ...sourceSection, passage: "A further independent edit." }, 0, practice.attribution)!;
    expect(await getQuestionExplanation(overLimit, quotaUser)).toMatchObject({ status: "limited", retryAfter: expect.any(Number) });
    expect(await getQuestionExplanation(content, quotaUser)).toMatchObject({ status: "ok", cached: true });
    expect(provider).toHaveBeenCalledTimes(20);
  });
});
