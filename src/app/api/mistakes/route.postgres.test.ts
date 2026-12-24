import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { POST as AI } from "@/app/api/explanations/question/route";
import { getWeaknessSummary } from "@/lib/diagnostics/weakness.server";
import { toLearnerContestPractice } from "@/lib/gym/contest-projection";
import { objectiveProjectionFixture } from "@/lib/gym/contest-projection.fixture";
import { getContestPractice, getContestPracticeIndex } from "@/lib/gym/contest-projection.server";
import { saveContestPractice } from "@/lib/gym/contest-practice-history.server";
import { gradeMistakeDrill, startMistakeDrill } from "@/lib/mistakes/drill.server";
import { loadMistakeSources } from "@/lib/mistakes/source.server";
import { prisma } from "@/lib/prisma";
import { mockPaperSchema, type MockPaper } from "@/lib/timed-mock/paper";
import { changeMock, startMock } from "@/lib/timed-mock/service";
import { GET } from "./route";
import { PATCH } from "./[id]/route";
import { POST as toggle } from "./toggle/route";
import { POST as drill } from "./drill/route";
import { POST as submit } from "./drill/submit/route";

const actor = vi.hoisted(() => ({ id: undefined as string | undefined, sameOrigin: true }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => actor.id && { id: actor.id } }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: async () => ({ valid: actor.sameOrigin }),
  getOriginErrorMessage: () => "Yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/ai/writing-grader", () => ({
  isWritingGraderEnabled: () => true,
  requestWritingJson: vi.fn(async () => ({
    value: { summary: "Câu này nói về dải cỏ.", takeaway: "Xác định từ khóa.", distractors: {}, evidenceQuote: null },
    model: "fixture-ai-model",
  })),
}));

const origin = "http://127.0.0.1/api/mistakes";
function body(value: object, method = "POST") {
  return new Request(origin, { method, body: JSON.stringify(value) });
}

describe.skipIf(process.env.TIMED_MOCK_INTEGRATION !== "1")("mistake notebook on disposable PostgreSQL", () => {
  const slug = "mistakes-" + randomUUID();
  const user = slug + "-one";
  const other = slug + "-two";
  const fixture = objectiveProjectionFixture("THPT", slug);
  const paper = fixture.timedMockPaper!.paper as MockPaper;
  const reading = paper.sections.find(section => section.id === "field-notes")!;
  const question = reading.questions[0];
  if (question.type === "choice") question.choices.push({ id: "c", text: "A new timetable" });
  reading.subjectGroups = undefined;
  for (let i = 1; i <= 11; i++) reading.questions.push({
    id: "review-" + i, type: "text", prompt: `Gap ${i}. Which habitat did the volunteers restore?`,
    variants: ["the wetland", "wetland"], points: 1, originalNumber: 10 + i,
  });
  paper.registration!.originalQuestions! += 11;
  paper.registration!.originalPoints! += 11;
  let contestId: string;
  let contestAttemptId: string;
  let ownerEntryId: string;
  const contestAccess = () => ({ kind: "contest", slug, attemptId: contestAttemptId });
  const day = 24 * 60 * 60 * 1000;

  beforeAll(async () => {
    const target = new URL(process.env.DATABASE_URL ?? "");
    if (target.hostname !== "127.0.0.1" || target.pathname !== "/englishphile_hsg_mock_test") throw new Error("Expected disposable mock database");
    vi.stubEnv("TIMED_MOCK_ENABLED", "1");
    mockPaperSchema.parse(paper);
    await prisma.user.createMany({ data: [user, other].map(id => ({
      id, email: id + "@example.invalid", displayName: "Notebook fixture", passwordHash: "fixture",
    })) });
    ({ id: contestId } = await prisma.contest.create({ data: {
      slug, title: fixture.title, sourceName: fixture.sourceName, contestType: "PAST_EXAM",
      status: "ENDED", visibility: "PUBLIC", durationMinutes: 90,
      timedMockPaper: { create: { paper: paper as Prisma.InputJsonValue } },
    } }));
  });

  afterAll(async () => {
    const target = new URL(process.env.DATABASE_URL ?? "");
    if (target.hostname === "127.0.0.1" && target.pathname === "/englishphile_hsg_mock_test") {
      await prisma.questionExplanation.deleteMany({ where: { paperSlug: slug } });
      if (contestId) {
        await prisma.timedMockAttempt.deleteMany({ where: { contestId } });
        await prisma.contest.delete({ where: { id: contestId } });
      }
      await prisma.user.deleteMany({ where: { id: { in: [user, other] } } });
    }
    vi.unstubAllEnvs();
  });

  it("collects wrong and blank objective answers once after a real Contest submission", async () => {
    const attempt = await startMock(slug, user);
    contestAttemptId = attempt.id;
    const changes = { "field-title": "c", "prep-1": "of" };
    await changeMock(slug, attempt.id, user, { operation: "save", revision: attempt.revision, changes });
    expect(await prisma.mistakeEntry.count({ where: { userId: user } })).toBe(0);
    const result = await changeMock(slug, attempt.id, user, { operation: "submit" });
    expect(result.submittedAt).toBeTruthy();
    await changeMock(slug, attempt.id, user, { operation: "submit" });
    const rows = await prisma.mistakeEntry.findMany({ where: { userId: user, paperSlug: slug } });
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ questionId: "field-title", wrongCount: 1, lastUserAnswer: "c", sourceKind: "CONTEST", status: "ACTIVE" }),
      expect.objectContaining({ questionId: "field-work", wrongCount: 1, lastUserAnswer: null, sourceKind: "CONTEST" }),
    ]));
    expect(rows.some(row => row.questionId === "prep-1" || row.questionType === "writing")).toBe(false);
    ownerEntryId = rows.find(row => row.questionId === "field-title")!.id;
  });

  it("merges a signed-in Gym attempt into the same question and leaves guests without database writes", async () => {
    const cards = (await getContestPracticeIndex()).filter(card => card.contestId === contestId && card.bank === "reading");
    const materialized = await Promise.all(cards.map(card => getContestPractice(card.id)));
    const practice = materialized.find(entry => entry?.paper.sections[0].questions.some(question => question.id === "field-title"))!;
    const revision = toLearnerContestPractice(practice).revision;
    const index = practice.paper.sections[0].questions.findIndex(question => question.id === "field-title");
    const answers = { [`q-${index + 1}`]: "c" };
    const where = { userId_paperSlug_questionId: { userId: user, paperSlug: slug, questionId: "field-title" } };
    expect((await saveContestPractice(undefined, practice, revision, randomUUID(), answers)).grade).toBeDefined();
    expect((await prisma.mistakeEntry.findUnique({ where }))?.wrongCount).toBe(1);
    const receipt = randomUUID();
    expect((await saveContestPractice(user, practice, revision, receipt, answers)).saved).toBe(true);
    await saveContestPractice(user, practice, revision, receipt, answers);
    expect(await prisma.mistakeEntry.findUnique({ where })).toMatchObject({ wrongCount: 2, correctStreak: 0, sourceKind: "GYM" });
  });

  it("keeps notebook rows, manual review actions and mutations private to their owner", async () => {
    actor.id = undefined;
    const guestNotebook = await GET(new Request(origin));
    expect(guestNotebook.status).toBe(200);
    expect(await guestNotebook.json()).toMatchObject({ activeCount: 0, entries: [] });
    expect(await (await drill(body({ taskType: "reading_comprehension" }))).json()).toEqual({ session: null, questions: [] });
    actor.id = other;
    expect(await (await GET(new Request(origin))).json()).toMatchObject({ activeCount: 0, entries: [] });
    const params = { params: Promise.resolve({ id: ownerEntryId }) };
    expect((await PATCH(body({ userNote: "private" }, "PATCH"), params)).status).toBe(404);
    expect((await toggle(body({ access: contestAccess(), questionId: "prep-1", saved: true }))).status).toBe(404);
    actor.id = user;
    actor.sameOrigin = false;
    expect((await PATCH(body({ userNote: "x" }, "PATCH"), params)).status).toBe(403);
    actor.sameOrigin = true;
    expect((await PATCH(body({ userNote: "x".repeat(501) }, "PATCH"), params)).status).toBe(400);
    expect((await PATCH(body({ errorTag: "COLLOCATION", userNote: "Ôn lại từ trong ngữ cảnh" }, "PATCH"), params)).status).toBe(200);
    const page = await (await GET(new Request(origin + "?dueOnly=1&category=READING&level=THPT&errorTag=COLLOCATION"))).json();
    expect(page.entries).toEqual([expect.objectContaining({ id: ownerEntryId, errorTag: "COLLOCATION", userNote: "Ôn lại từ trong ngữ cảnh" })]);
    expect(page.dueCount).toBeGreaterThanOrEqual(10);
    const manual = (saved: boolean) => toggle(body({ access: contestAccess(), questionId: "prep-1", saved }));
    expect((await manual(true)).status).toBe(200);
    expect((await manual(true)).status).toBe(200);
    const where = { userId_paperSlug_questionId: { userId: user, paperSlug: slug, questionId: "prep-1" } };
    expect(await prisma.mistakeEntry.findUnique({ where })).toMatchObject({ wrongCount: 0, status: "ACTIVE" });
    expect((await manual(false)).status).toBe(200);
    expect(await prisma.mistakeEntry.findUnique({ where })).toMatchObject({ status: "ARCHIVED" });
  });

  it("counts only the owner's completed responses and respects the attempt window", async () => {
    const now = new Date();
    const [all, recent, stranger, guest] = await Promise.all([
      getWeaknessSummary(user, "all", now),
      getWeaknessSummary(user, "30d", new Date(now.getTime() + 31 * day)),
      getWeaknessSummary(other),
      getWeaknessSummary(undefined),
    ]);
    expect(all.totalObjectiveAttempted).toBe(3);
    expect(all.buckets).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: "reading_comprehension", attemptedCount: 2, correctCount: 0 }),
      expect.objectContaining({ key: "lexico_grammar_other", attemptedCount: 1, correctCount: 1 }),
    ]));
    expect(recent).toMatchObject({ totalObjectiveAttempted: 0, totalActiveMistakes: all.totalActiveMistakes });
    expect(stranger).toEqual(guest);
    expect(guest.buckets).toEqual([]);
  });

  it("starts ten due questions without keys, rejects another user's token, and applies the schedule once", async () => {
    actor.id = user;
    const response = await drill(body({ category: "READING", level: "THPT" }));
    expect(response.status).toBe(200);
    const raw = await response.text();
    const taking = JSON.parse(raw);
    expect(taking.questions).toHaveLength(10);
    expect(raw).not.toMatch(/"key"|"variants"|"explanation"|examOrigin|2025–2026|tỉnh thử nghiệm/);
    expect(raw).not.toContain(slug);
    actor.id = other;
    expect((await submit(body({ session: taking.session, answers: {} }))).status).toBe(409);
    actor.id = user;
    const before = Date.now();
    const first = await submit(body({ session: taking.session, answers: {} }));
    expect(first.status).toBe(200);
    const wrong = await first.json();
    expect(wrong.score).toBe(0);
    const firstId = taking.questions[0].id;
    const next = Date.parse(wrong.items.find((entry: { id: string }) => entry.id === firstId).nextReviewAt);
    expect(next).toBeGreaterThanOrEqual(before + day);
    expect(next).toBeLessThanOrEqual(Date.now() + day);
    expect((await submit(body({ session: taking.session, answers: {} }))).status).toBe(409);

    const future = new Date(next + day);
    const second = await startMistakeDrill(user, { category: "READING" }, future);
    const answerKey = async (ids: { id: string }[]) => {
      const entries = await prisma.mistakeEntry.findMany({ where: { userId: user, id: { in: ids.map(row => row.id) } } });
      const resolved = await loadMistakeSources(entries);
      return Object.fromEntries(resolved.map(({ entry, question }) =>
        [entry.id, question.type === "choice" ? question.key! : question.variants[0]]));
    };
    const firstCorrect = await gradeMistakeDrill(user, { session: second.session!, answers: await answerKey(second.questions) }, future);
    expect(firstCorrect.score).toBe(second.questions.length);
    expect(firstCorrect.items.every(item => item.correctStreak === 1 && Date.parse(item.nextReviewAt) === future.getTime() + 3 * day)).toBe(true);
    const later = new Date(future.getTime() + 3 * day + 1);
    // Move the three still-due, unreviewed questions aside to exercise the same ten.
    await prisma.mistakeEntry.updateMany({
      where: { userId: user, category: "READING", correctStreak: 0 }, data: { nextReviewAt: new Date(later.getTime() + day) },
    });
    const third = await startMistakeDrill(user, { category: "READING" }, later);
    const mastered = await gradeMistakeDrill(user, { session: third.session!, answers: await answerKey(third.questions) }, later);
    expect(mastered.items).toHaveLength(10);
    expect(mastered.items.every(item => item.status === "MASTERED" && item.correctStreak === 2)).toBe(true);

    const textQuestion = firstCorrect.items.find(item => item.key.type === "text")!;
    const ask = (receipt?: string) => AI(body({ access: { kind: "mistake", receipt }, questionId: textQuestion.id }));
    expect((await ask()).status).toBe(404);
    expect((await ask(firstCorrect.receipt + "a")).status).toBe(404);
    expect(await (await ask(firstCorrect.receipt)).json()).toMatchObject({ cached: false, explanation: { summary: "Câu này nói về dải cỏ." } });
    expect(await (await ask()).json()).toMatchObject({ cached: true });
    actor.id = other;
    expect((await ask(firstCorrect.receipt)).status).toBe(404);
  });

  it("allows an owner to review upcoming active mistakes of the requested type only", async () => {
    actor.id = user;
    const nextReviewAt = new Date(Date.now() + 10 * day);
    await prisma.mistakeEntry.updateMany({ where: { userId: user, status: "ACTIVE" }, data: { nextReviewAt } });
    expect((await startMistakeDrill(user, {})).questions).toEqual([]);
    expect((await startMistakeDrill(user, { taskType: "reading_comprehension" })).questions.length).toBeGreaterThan(0);
    const taking = await (await drill(body({ taskType: "word_formation" }))).json();
    expect(taking.questions).toHaveLength(2);
    expect(JSON.stringify(taking)).not.toMatch(/"key"|"variants"|"explanation"|examOrigin/);
    expect((await submit(body({ session: taking.session, answers: {} }))).status).toBe(200);
  });
});
