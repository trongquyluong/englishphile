import "server-only";

import { isDeepStrictEqual } from "node:util";
import { Prisma, type TimedMockAttempt } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { recordSubmissionActivity } from "@/lib/streak/service";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { captureContestMistakes, scheduleMistakeCapture } from "@/lib/mistakes/capture.server";
import type { ContestStructure } from "@/lib/contest-catalog-filter";
import { archiveSlug, type ArchiveRegistration } from "./archive-registration";
import { mockEditionForSlug, openingContestSlug, timedMockEnabled } from "./feature";
import { learnerPaper, mockOriginalPoints, mockPaperSchema, mockPaperSettings, mockPracticeCoverage, mockScoredPoints, type MockAnswer, type MockAnswers, type MockPaper } from "./paper";
import { scoreMock, validAnswer, writingTasks, type MockResult } from "./scoring";
import { projectWritingCriteria, projectWritingFeedback } from "./writing-feedback";

import { gymMockAttemptPrefix } from "./attempt-scope";
import { projectMockReview } from "./review";
import { visibleMockScore } from "./published-score";

type Transaction = Prisma.TransactionClient;
export type MockState = ReturnType<typeof projectAttempt>;
export class MockConflict extends Error {
  constructor(public status: 403 | 404 | 409 | 422 | 503, message: string) { super(message); }
}
const missing = () => new MockConflict(404, "Bài thi thử chưa khả dụng.");
const asJson = (value: MockAnswers | MockPaper | MockResult) => value as Prisma.InputJsonValue;

export async function mockClock(tx: Transaction) {
  const [row] = await tx.$queryRaw<Array<{ now: Date }>>`SELECT date_trunc('milliseconds', clock_timestamp()) AS now`;
  return row.now;
}

const mockContestWhere = {
  contestType: "PAST_EXAM", status: "ENDED", visibility: { in: ["PUBLIC", "UNLISTED"] }, startsAt: null, endsAt: null,
} satisfies Prisma.ContestWhereInput;

async function contestForMock(slug: string, db: Transaction = prisma) {
  if (!timedMockEnabled() || !archiveSlug.test(slug) || slug === openingContestSlug) return null;
  const contest = await db.contest.findFirst({
    where: { slug, ...mockContestWhere },
    select: {
      id: true, title: true, description: true, durationMinutes: true, sourceName: true, visibility: true,
      timedMockPaper: { select: { paper: true } },
    },
  });
  if (!contest) return null;
  const paper = registeredPaper(slug, contest.timedMockPaper?.paper, contest.durationMinutes, contest.visibility);
  return paper ? { ...contest, paper } : null;
}

function registeredPaper(slug: string, value: unknown, durationMinutes: number | null, visibility: string) {
  const parsed = mockPaperSchema.safeParse(value);
  if (!parsed.success || durationMinutes !== mockPaperSettings(parsed.data).durationMinutes) return null;
  const edition = mockEditionForSlug(slug);
  const paper = parsed.data;
  const registered = paper.registration
    ? !edition && paper.registration.slug === slug && visibility === "PUBLIC"
    : (paper.edition ?? "nghe-an") === edition;
  return registered ? paper : null;
}

const isPlayable = (paper: MockPaper) => paper.excludedListening || isListeningLearnerEnabled();

type PlayableMockCatalogEntry = {
  registered: boolean;
  kind?: ArchiveRegistration["kind"];
  structure: ContestStructure;
};

export async function getPlayableMockCatalog(slugs: string[], level?: ArchiveRegistration["level"]): Promise<Map<string, PlayableMockCatalogEntry>> {
  const listeningEnabled = isListeningLearnerEnabled();
  const contests = await prisma.contest.findMany({
    where: { ...mockContestWhere, slug: { in: slugs } },
    select: { slug: true, durationMinutes: true, visibility: true, timedMockPaper: { select: { paper: true } } },
  });
  return new Map(contests.flatMap(contest => {
    const paper = registeredPaper(contest.slug, contest.timedMockPaper?.paper, contest.durationMinutes, contest.visibility);
    if (!paper || !isPlayable(paper) || (level && paper.registration && paper.registration.level !== level)) return [];
    const questions = paper.sections.flatMap(section => section.questions);
    const hasWriting = questions.some(question => question.type === "writing");
    const structure: ContestStructure = {
      questionCount: questions.length, hasWriting, autoScored: !hasWriting && questions.every(question => mockScoredPoints(question) > 0),
    };
    if (listeningEnabled) {
      structure.hasListening = !paper.excludedListening;
      structure.excludedListening = paper.excludedListening || Boolean(paper.omittedListeningParts?.length) ||
        Boolean(paper.registration?.omitted.some(section => section.category === "LISTENING"));
    }
    return [[contest.slug, { registered: Boolean(paper.registration), kind: paper.registration?.kind, structure }] as const];
  }));
}

export async function getMockLanding(slug: string) {
  const contest = await contestForMock(slug);
  if (!contest) return null;
  const { paper } = contest;
  if (!isPlayable(paper)) return null;
  return { title: contest.title, description: contest.description, excludedListening: paper.excludedListening,
    ...mockPaperSettings(paper), originalPoints: mockOriginalPoints(paper), practice: mockPracticeCoverage(paper, isListeningLearnerEnabled()), max: scoreMock(paper, {}).max, sourceName: contest.sourceName, sections: paper.sections.map(({ id, title }) => ({ id, title })) };
}

export function projectAttempt(row: TimedMockAttempt, title: string, now: Date) {
  const listening = isListeningLearnerEnabled();
  const paper = row.paper as MockPaper;
  const visible = learnerPaper(paper, listening);
  const visibleIds = new Set(visible.flatMap(section => section.questions.map(question => question.id)));
  const stored = row.result as MockResult | null;
  const result = stored && {
    paperVersion: stored.paperVersion, max: stored.max, total: stored.total, pending: stored.pending,
    sections: stored.sections.map(({ category, points, max }) => ({ category, points, max })),
    writing: stored.writing.map(grade => ({ id: grade.id, criteria: projectWritingCriteria(grade) })),
  };
  const writing = row.submittedAt && stored ? writingRecap(visible, row.answers as MockAnswers, paper, stored) : [];
  const hiddenListening = !listening && !paper.excludedListening;
  return {
    id: row.id, title, revision: row.revision,
    deadline: row.deadline.toISOString(), serverTime: now.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    sections: row.submittedAt ? [] : visible,
    answers: row.submittedAt ? {} : Object.fromEntries(Object.entries(row.answers as MockAnswers).filter(([id]) => visibleIds.has(id))),
    result: result && visibleMockScore(result, hiddenListening),
    grading: Boolean(result?.pending && row.gradingUntil && row.gradingUntil > now), writing,
    hiddenListening, excludedListening: paper.excludedListening, originalPoints: mockOriginalPoints(paper), ...mockPaperSettings(paper),
    practice: mockPracticeCoverage(paper, listening),
  };
}

function writingRecap(visible: ReturnType<typeof learnerPaper>, answers: MockAnswers, paper: MockPaper, result: MockResult) {
  const tasks = new Map(writingTasks(paper, answers).tasks.map(task => [task.id, task]));
  return visible.flatMap(section => section.questions.flatMap(question => {
    if (question.type !== "writing") return [];
    const answer = answers[question.id];
    const writing = typeof answer === "object" && "text" in answer ? answer : undefined;
    const selected = question.choices.find(choice => choice.id === writing?.choice);
    const grade = result.writing.find(item => item.id === question.id);
    const task = tasks.get(question.id);
    const feedback = grade?.feedback && task && projectWritingFeedback(grade.feedback, task, paper.version, grade.criteria);
    const status = grade ? "graded" : !writing?.text.trim() ? "blank" : task ? "pending" : "selection";
    return [{
      id: question.id, title: selected?.title ?? question.title, max: question.points,
      points: grade ? grade.criteria.reduce((sum, item) => sum + item.score, 0) : status === "blank" ? 0 : null,
      criteria: grade ? projectWritingCriteria(grade) : [],
      summary: feedback ? feedback.summary : null,
      status,
    }];
  }));
}

async function complete(tx: Transaction, row: TimedMockAttempt, now: Date) {
  if (row.submittedAt) return row;
  return tx.timedMockAttempt.update({
    where: { id: row.id },
    data: {
      submittedAt: now >= row.deadline ? row.deadline : now,
      result: asJson(scoreMock(row.paper as MockPaper, row.answers as MockAnswers)),
    },
  });
}

export async function lockMockAttempt(tx: Transaction, id: string, userId?: string, contestId?: string) {
  const rows = await tx.$queryRaw<TimedMockAttempt[]>`
    SELECT * FROM "TimedMockAttempt" WHERE "id" = ${id} AND "id" NOT LIKE ${gymMockAttemptPrefix + "%"}
    ${userId ? Prisma.sql`AND "userId" = ${userId}` : Prisma.empty}
    ${contestId ? Prisma.sql`AND "contestId" = ${contestId}` : Prisma.empty}
    FOR UPDATE`;
  const row = rows[0];
  if (!row) throw missing();
  return row;
}

export async function startMock(slug: string, userId: string) {
  let finalized: TimedMockAttempt | undefined;
  const result = await prisma.$transaction(async tx => {
    const contest = await contestForMock(slug, tx);
    if (!contest) throw missing();
    const { paper } = contest;
    const { durationMinutes } = mockPaperSettings(paper);
    const key = `timed-mock:${contest.id}:${userId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
    const existing = await tx.timedMockAttempt.findFirst({ where: { contestId: contest.id, userId, submittedAt: null }, select: { id: true } });
    const row = existing ? await lockMockAttempt(tx, existing.id, userId, contest.id) : null;
    const now = await mockClock(tx);
    if (row && !row.submittedAt && now >= row.deadline) {
      finalized = await complete(tx, row, now);
      return projectAttempt(finalized, contest.title, now);
    }
    if (row) return projectAttempt(row, contest.title, now);
    if (!isPlayable(paper)) throw missing();
    const created = await tx.timedMockAttempt.create({
      data: { contestId: contest.id, userId, startedAt: now, deadline: new Date(now.getTime() + durationMinutes * 60_000),
        answers: {}, paper: asJson(paper) },
    });
    return projectAttempt(created, contest.title, now);
  });
  if (finalized) {
    const submitted = finalized;
    await scheduleMistakeCapture(() => captureContestMistakes(submitted, slug));
  }
  if (result.submittedAt) await recordSubmissionActivity(userId, "contest", new Date(result.submittedAt));
  return result;
}

type MockOperation =
  | { operation: "read" | "submit" }
  | { operation: "save"; revision: number; changes: Record<string, MockAnswer> };

export async function changeMock(slug: string, attemptId: string, userId: string, input: MockOperation) {
  const contest = await contestForMock(slug);
  if (!contest) throw missing();
  let finalized: TimedMockAttempt | undefined;
  const result = await prisma.$transaction(async tx => {
    const row = await lockMockAttempt(tx, attemptId, userId, contest.id);
    const now = await mockClock(tx);
    if (row.submittedAt) return projectAttempt(row, contest.title, now);
    if (now >= row.deadline || input.operation === "submit") {
      finalized = await complete(tx, row, now);
      return projectAttempt(finalized, contest.title, now);
    }
    if (input.operation !== "save") return projectAttempt(row, contest.title, now);
    const answers = row.answers as MockAnswers;
    if (input.revision !== row.revision) {
      const repeated = Object.entries(input.changes).every(([id, value]) => isDeepStrictEqual(value, answers[id]));
      if (!repeated) throw new MockConflict(409, "Bài đã thay đổi trên thiết bị khác. Hãy tải lại trước khi ghi đè.");
      return projectAttempt(row, contest.title, now);
    }
    const listening = isListeningLearnerEnabled();
    const paper = row.paper as MockPaper;
    const questions = new Map(paper.sections.filter(section => listening || section.category !== "LISTENING")
      .flatMap(section => section.questions.map(question => [question.id, question] as const)));
    for (const [id, answer] of Object.entries(input.changes)) {
      const question = questions.get(id);
      if (!question || !validAnswer(question, answer)) throw new MockConflict(422, "Câu trả lời không hợp lệ.");
    }
    const updated = await tx.timedMockAttempt.update({
      where: { id: row.id }, data: { answers: asJson({ ...answers, ...input.changes }), revision: { increment: 1 } },
    });
    return projectAttempt(updated, contest.title, now);
  });
  if (finalized) {
    const submitted = finalized;
    await scheduleMistakeCapture(() => captureContestMistakes(submitted, slug));
  }
  if (result.submittedAt) await recordSubmissionActivity(userId, "contest", new Date(result.submittedAt));
  return result;
}

export async function latestMock(slug: string, userId: string) {
  const contest = await contestForMock(slug);
  if (!contest) return null;
  const row = await prisma.timedMockAttempt.findFirst({
    where: { contestId: contest.id, userId, NOT: { id: { startsWith: gymMockAttemptPrefix } } }, orderBy: [{ startedAt: "desc" }, { id: "desc" }], select: { id: true },
  });
  return row ? changeMock(slug, row.id, userId, { operation: "read" }) : null;
}

export async function getSubmittedMockSnapshot(slug: string, attemptId: string, userId: string) {
  const contest = await contestForMock(slug);
  if (!contest) return null;
  const attempt = await prisma.timedMockAttempt.findFirst({
    where: { id: attemptId, contestId: contest.id, userId, submittedAt: { not: null }, NOT: { id: { startsWith: gymMockAttemptPrefix } } },
    select: { paper: true, answers: true, result: true, gradingUntil: true },
  });
  if (!attempt?.result) return null;
  const snapshot = mockPaperSchema.safeParse(attempt.paper);
  if (!snapshot.success) return null;
  return { attempt, paper: snapshot.data, contest };
}

export async function getMockReview(slug: string, attemptId: string, userId: string) {
  const snapshot = await getSubmittedMockSnapshot(slug, attemptId, userId);
  if (!snapshot) return null;
  const { attempt, paper, contest } = snapshot;
  const result = attempt.result as MockResult;
  return { title: contest.title, ...mockPaperSettings(paper),
    practice: mockPracticeCoverage(paper, isListeningLearnerEnabled()),
    pending: result.pending, grading: Boolean(attempt.gradingUntil && attempt.gradingUntil > new Date()),
    ...projectMockReview(paper, attempt.answers as MockAnswers, result, isListeningLearnerEnabled()),
  };
}

export async function settleExpiredMocks() {
  if (!timedMockEnabled()) return 0;
  const completed = await prisma.$transaction(async tx => {
    const now = await mockClock(tx);
    const rows = await tx.$queryRaw<TimedMockAttempt[]>`
      SELECT * FROM "TimedMockAttempt" WHERE "submittedAt" IS NULL AND "deadline" <= ${now} AND "id" NOT LIKE ${gymMockAttemptPrefix + "%"}
      ORDER BY "deadline" FOR UPDATE SKIP LOCKED LIMIT 25`;
    const completed = [];
    for (const row of rows) completed.push(await complete(tx, row, now));
    return completed;
  });
  if (completed.length) {
    await scheduleMistakeCapture(async () => {
      const contests = await prisma.contest.findMany({
        where: { id: { in: completed.map(attempt => attempt.contestId) } }, select: { id: true, slug: true },
      });
      const slugs = new Map(contests.map(({ id, slug }) => [id, slug]));
      for (const attempt of completed) {
        const slug = slugs.get(attempt.contestId);
        if (slug) await captureContestMistakes(attempt, slug);
      }
    });
  }
  await Promise.all(completed.map((row) => recordSubmissionActivity(row.userId, "contest", row.submittedAt)));
  return completed.length;
}
