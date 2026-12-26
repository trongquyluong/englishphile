import { getAuthSecret } from "@/lib/config";
import { questionSetVersion } from "@/lib/question-set-version";
import { parseContestAnswerEntries } from "@/lib/security/submission-input";
import { hasTimedMock, openingContestSlug } from "@/lib/timed-mock/feature";
import { Prisma, type Contest, type ContestAttempt, type ContestAttemptStatus, type ContestStatus, type ContestType, type ContestVisibility } from "@prisma/client";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { toLearnerContestResult, toStoredContestAttemptResult, type LearnerContestResult } from "@/lib/dto/contest-attempt";
import { normalizeLearnerQuestionOptions } from "@/lib/dto/learner-question";
import { gradedReviewKey } from "@/lib/graded-review-key";
import { generateSlug } from "@/lib/import/duplicates";
import { prisma } from "@/lib/prisma";
import { getContestListeningTranscriptReviews } from "@/lib/listening-transcript-review";
import { recordSubmissionActivity } from "@/lib/streak/service";
import {
  evaluateLockedContestStart,
  getContestAvailabilityDecision,
} from "@/lib/security/contest-start-decision";
import { evaluateAccessGrant } from "@/lib/security/access-grant-decision";
import { claimSingleWinner } from "@/lib/security/replay-guard";
import { lockContestForAdminMutation, shareLockPublishedProblems, TIMED_MOCK_MANIFEST_REQUIRED } from "@/lib/admin/mutation-locks";
import { isContentAdminTransactionAuthorizationError, requireContentAdminInTransaction } from "@/lib/auth/content-admin-transaction";
import { hasListeningContest, isListeningLearnerEnabled } from "@/lib/listening-learner-access";

const contestContent = {
  problems: {
    orderBy: { orderIndex: "asc" },
    include: { problem: { include: { questions: { orderBy: { orderIndex: "asc" } } } } },
  },
  sections: {
    orderBy: { orderIndex: "asc" },
    include: { questions: { orderBy: { orderIndex: "asc" } } },
  },
} satisfies Prisma.ContestInclude;

export type ContestWithProblems = Prisma.ContestGetPayload<{ include: typeof contestContent }>;

function toJson(value: unknown) {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

export function parseContestType(value: string): ContestType {
  if (value === "PAST_EXAM" || value === "LIVE_CONTEST" || value === "PRACTICE_CONTEST") return value;
  return "PRACTICE_CONTEST";
}

export function parseContestStatus(value: string): ContestStatus {
  if (value === "DRAFT" || value === "SCHEDULED" || value === "LIVE" || value === "ENDED" || value === "ARCHIVED") return value;
  return "DRAFT";
}

export function parseContestVisibility(value: string): ContestVisibility {
  if (value === "PUBLIC" || value === "PRIVATE" || value === "UNLISTED") return value;
  return "PUBLIC";
}

export type LegacyContestScheduleResult =
  | { ok: true }
  | { ok: false; message: string };

export function validateLegacyContestSchedule(data: {
  status: ContestStatus;
  durationMinutes?: number | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
}, now = new Date()): LegacyContestScheduleResult {
  // Draft, archived, and ended records remain editable historical content;
  // active schedule constraints apply only when the submitted state is active.
  if (!["SCHEDULED", "LIVE"].includes(data.status)) return { ok: true };
  if (data.durationMinutes !== null && data.durationMinutes !== undefined && data.durationMinutes <= 0) {
    return { ok: false, message: "Thời lượng contest phải lớn hơn 0." };
  }
  if (data.startsAt && data.endsAt && data.endsAt <= data.startsAt) {
    return { ok: false, message: "Thời gian kết thúc phải sau thời gian bắt đầu." };
  }
  if (data.endsAt && data.endsAt <= now) {
    return { ok: false, message: "Contest đã kết thúc nên không thể đặt ở trạng thái đang hoạt động." };
  }
  if (data.status === "SCHEDULED" && (!data.startsAt || data.startsAt <= now)) {
    return { ok: false, message: "Contest đã lên lịch cần thời gian bắt đầu trong tương lai." };
  }
  if (data.status === "LIVE" && data.startsAt && data.startsAt > now) {
    return { ok: false, message: "Contest chưa đến thời gian bắt đầu nên chưa thể đặt LIVE." };
  }
  return { ok: true };
}

export function getPublicContestWhere(now = new Date()): Prisma.ContestWhereInput {
  return {
    ...contestPublishedLinksWhere,
    visibility: "PUBLIC",
    slug: { not: openingContestSlug },
    OR: [
      { status: { in: ["LIVE", "ENDED"] } },
      { status: "SCHEDULED", startsAt: { lte: now } },
      { contestType: "PAST_EXAM", status: { in: ["SCHEDULED", "LIVE", "ENDED"] } },
      { contestType: "PRACTICE_CONTEST", status: { in: ["SCHEDULED", "LIVE", "ENDED"] } },
    ],
  };
}

export function canFinishArchivedContest(
  contest: Pick<Contest, "slug" | "durationMinutes" | "endsAt">,
  startedAt: Date,
  now = new Date(),
) {
  return contest.slug === openingContestSlug && contest.durationMinutes !== null &&
    now.getTime() <= startedAt.getTime() + contest.durationMinutes * 60_000 &&
    (!contest.endsAt || now <= contest.endsAt);
}

export function contestDeadline(contest: Pick<Contest, "durationMinutes" | "endsAt" | "contestType" | "slug">, startedAt: Date) {
  const duration = contest.durationMinutes && contest.durationMinutes > 0
    ? startedAt.getTime() + contest.durationMinutes * 60_000 : Infinity;
  const closing = contest.contestType === "LIVE_CONTEST" || contest.slug === openingContestSlug
    ? contest.endsAt?.getTime() ?? Infinity : Infinity;
  const deadline = Math.min(duration, closing);
  return Number.isFinite(deadline) ? new Date(deadline) : null;
}

export function hasTimedContestSnapshot(attempt: Pick<ContestAttempt, "deadline" | "draftFields">) {
  // New timed attempts start with an empty object. A missing snapshot has no saved work to grade.
  return Boolean(attempt.deadline && attempt.draftFields !== null &&
    typeof attempt.draftFields === "object" && !Array.isArray(attempt.draftFields));
}

export const expiredContestWithoutSnapshotMessage = "Lượt này đã hết giờ trước khi có bản lưu. Lịch sử ghi nhận lượt chưa nộp và không tính điểm.";
export const contestContentChangedMessage = "Đề đã thay đổi hoặc không thể xác nhận phiên bản bạn đã mở. Các đáp án đã lưu vẫn được giữ. Lượt này không tính điểm.";

export class ContestSnapshotUnavailable extends Error {
  constructor() {
    super(expiredContestWithoutSnapshotMessage);
    this.name = "ContestSnapshotUnavailable";
  }
}

export function contestQuestionVersion(contest: ContestWithProblems) {
  const questions = [
    ...contest.problems.flatMap(({ problem }) => problem.questions),
    ...contest.sections.flatMap(({ questions }) => questions),
  ];
  return questionSetVersion(questions, getAuthSecret());
}

export type TimedContestOperation =
  | { operation: "read" }
  | { operation: "save" | "submit"; revision: number; version: string; fields: Record<string, string> };

export function contestDraftFields(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

export function getContestAvailability(
  contest: Pick<Contest, "contestType" | "status" | "startsAt" | "endsAt">,
  now = new Date(),
) {
  return getContestAvailabilityDecision(contest, now);
}

export type ContestCountSource = {
  problems: ReadonlyArray<{
    section: string;
    problem: {
      questions: ReadonlyArray<unknown>;
    };
  }>;
  sections: ReadonlyArray<{
    id?: string;
    title?: string;
    questions: ReadonlyArray<unknown>;
  }>;
};

/**
 * Derive playable problem, section, and question totals from the same data
 * rendered by ContestStartPage so listing, detail, and start stay in sync.
 */
export function getContestPlayableCounts(contest: ContestCountSource) {
  const problemCount = contest.problems.length;
  const problemQuestionCount = contest.problems.reduce(
    (sum, item) => sum + item.problem.questions.length,
    0,
  );
  const sectionCount = contest.sections.length;
  const sectionQuestionCount = contest.sections.reduce(
    (sum, section) => sum + section.questions.length,
    0,
  );
  const totalQuestions = problemQuestionCount + sectionQuestionCount;

  const problemSections = [...new Set(contest.problems.map((item) => item.section))];
  const sectionSummaries = [
    ...problemSections.map((section) => {
      const sectionProblems = contest.problems.filter((item) => item.section === section);
      const questionCount = sectionProblems.reduce(
        (sum, item) => sum + item.problem.questions.length,
        0,
      );
      return {
        key: `problem:${section}`,
        title: section,
        problemCount: sectionProblems.length,
        questionCount,
        detail: `${sectionProblems.length} bài · ${questionCount} câu`,
      };
    }),
    ...contest.sections.map((section, index) => ({
      key: `section:${section.id ?? index}`,
      title: section.title ?? `Phần ${index + 1}`,
      problemCount: 0,
      questionCount: section.questions.length,
      detail: `${section.questions.length} câu`,
    })),
  ];

  return {
    problemCount,
    problemQuestionCount,
    sectionCount,
    sectionQuestionCount,
    totalQuestions,
    sectionSummaries,
  };
}

export const contestPublishedLinksWhere = {
  problems: {
    none: {
      problem: { OR: [
        { contentStatus: { not: "PUBLISHED" } },
        { questions: { none: {} } },
        { questions: { some: { contentStatus: { not: "PUBLISHED" } } } },
      ] },
    },
  },
} satisfies Prisma.ContestWhereInput;

function hasPublishedContestProblems(contest: ContestWithProblems) {
  return contest.problems.every(({ problem }) =>
    problem.contentStatus === "PUBLISHED" &&
    problem.questions.length > 0 &&
    problem.questions.every((question) => question.contentStatus === "PUBLISHED"),
  );
}

export async function findContestByIdOrSlug(idOrSlug: string, options: { adminPreview?: boolean } = {}) {
  const contest = await prisma.contest.findFirst({
    where: {
      slug: { not: openingContestSlug },
      OR: [{ id: idOrSlug }, { slug: idOrSlug }],
      ...(options.adminPreview ? {} : contestPublishedLinksWhere),
    },
    include: { timedMockPaper: { select: { contestId: true } }, ...contestContent },
  });
  if (!contest || (!isListeningLearnerEnabled() && hasListeningContest(contest))) return null;
  if (!options.adminPreview && !hasPublishedContestProblems(contest)) return null;
  return contest;
}

export type ContestAttemptAccess = { grantId?: string | null; bypassPrivateAccess?: boolean };

export class ContestAttemptUnavailable extends Error {
  constructor(message = "Lượt làm không khả dụng.") {
    super(message);
    this.name = "ContestAttemptUnavailable";
  }
}

async function authorizeContestAttempt(
  tx: Prisma.TransactionClient,
  contestId: string,
  userId: string,
  access: ContestAttemptAccess,
  request: { kind: "start" | "summary" | "resume" | "review" | "submit" | "settle"; attemptId?: string },
) {
  if (access.bypassPrivateAccess) {
    try {
      await requireContentAdminInTransaction(tx, userId);
    } catch (error) {
      if (isContentAdminTransactionAuthorizationError(error)) throw new ContestAttemptUnavailable();
      throw error;
    }
  }
  const locked = await lockContestForAdminMutation(tx, contestId);
  if (!locked || locked.hasTimedMock) throw new ContestAttemptUnavailable();

  const query = {
    where: { id: contestId },
    include: { timedMockPaper: { select: { contestId: true } }, ...contestContent },
  } satisfies Prisma.ContestFindUniqueArgs;
  let contest = await tx.contest.findUnique(query);
  if (!contest || hasTimedMock(contest) || contest.slug === openingContestSlug) throw new ContestAttemptUnavailable();

  // Editorial mutations lock the parent Problem. Reload the content after
  // acquiring shared locks in the same order.
  const linked = contest.problems.map(({ problemId }) => problemId);
  if (linked.length > 0) {
    const published = await shareLockPublishedProblems(tx, linked);
    if (published.length !== linked.length) throw new ContestAttemptUnavailable();
    contest = await tx.contest.findUniqueOrThrow(query);
  }
  if (!hasPublishedContestProblems(contest) ||
      (!isListeningLearnerEnabled() && hasListeningContest(contest))) throw new ContestAttemptUnavailable();

  const attempt = request.attemptId
    ? await tx.contestAttempt.findFirst({ where: { id: request.attemptId, contestId, userId } })
    : null;
  if (request.kind !== "start" && request.kind !== "summary" && !attempt) throw new ContestAttemptUnavailable();
  const scheduledDeadline = attempt ? contestDeadline(contest, attempt.startedAt) : null;
  const deadline = attempt?.deadline ?? scheduledDeadline;
  const closesEarlier = contest.contestType === "LIVE_CONTEST" && contest.endsAt && deadline && contest.endsAt < deadline;
  const effectiveDeadline = closesEarlier ? contest.endsAt : deadline;
  let now = new Date();
  if (deadline) {
    const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT timezone('UTC', clock_timestamp()) AS "now"`;
    now = clock.now;
  }
  const grantRow = contest.visibility === "PRIVATE" && !access.bypassPrivateAccess && access.grantId
    ? await tx.contestAccessGrant.findUnique({ where: { id: access.grantId } })
    : null;
  const grant = grantRow ? { ...grantRow, contest } : null;
  if (contest.visibility === "PRIVATE" && !access.bypassPrivateAccess &&
      !evaluateAccessGrant(grant, { userId, contestId, now }).valid) {
    throw new ContestAttemptUnavailable("Bạn cần nhập mã truy cập để vào contest riêng tư này.");
  }

  const hasContent = contest.problems.length > 0 || contest.sections.some(({ questions }) => questions.length > 0);
  const availability = evaluateLockedContestStart(contest, {
    userId, now, hasContent, grant, bypassPrivateAccess: access.bypassPrivateAccess === true,
  });
  if (request.kind === "review") {
    if (!attempt || !attempt.submittedAt || !["SUBMITTED", "LATE", "NEEDS_REVIEW"].includes(attempt.status) ||
        contest.status === "DRAFT") throw new ContestAttemptUnavailable();
  } else if (request.kind !== "summary" && !availability.allowed) {
    // An existing live attempt can reach settlement at its deadline. The
    // submit path grades only saved work after that deadline.
    const closedLive = availability.reason === "unavailable" && contest.contestType === "LIVE_CONTEST" &&
      contest.status !== "DRAFT" && contest.status !== "ARCHIVED" &&
      (!contest.startsAt || contest.startsAt <= now) && !!attempt && !!effectiveDeadline && effectiveDeadline <= now;
    if (!closedLive) throw new ContestAttemptUnavailable(availability.message);
  }
  if (request.kind === "settle" && (contest.visibility === "PRIVATE" || !deadline || deadline > now)) {
    throw new ContestAttemptUnavailable();
  }
  return { contest, attempt, deadline: effectiveDeadline, now };
}

function canReviewContestSnapshot(contest: ContestWithProblems, result: LearnerContestResult) {
  const problems = new Map(contest.problems.map(({ problem }) => [problem.id, new Set(problem.questions.map(({ id }) => id))]));
  const sections = new Map(contest.sections.map(({ id, questions }) => [id, new Set(questions.map((question) => question.id))]));
  return result.problems.every(({ problemId, results }) =>
    problems.has(problemId) && results.every(({ questionId }) => problems.get(problemId)!.has(questionId))) &&
    result.sectionResults.every(({ sectionId, results }) =>
      sections.has(sectionId) && results.every(({ questionId }) => sections.get(sectionId)!.has(questionId)));
}

export async function loadContestAttempt(
  contestId: string, attemptId: string, userId: string, access: ContestAttemptAccess, kind: "resume" | "review",
) {
  if (!attemptId || attemptId.length > 128) return null;
  try {
    return await prisma.$transaction(async (tx) => {
      const authorized = await authorizeContestAttempt(tx, contestId, userId, access, { kind, attemptId });
      const { contest, now, deadline } = authorized;
      let { attempt } = authorized;
      if (!attempt) return null;
      if (kind === "resume" && attempt.status === "IN_PROGRESS" && !deadline && !attempt.questionVersion) {
        // Bind legacy untimed work when reopening the currently authorized
        // paper. A form from an earlier render must present its own version.
        attempt = await tx.contestAttempt.update({
          where: { id: attempt.id },
          data: { questionVersion: contestQuestionVersion(contest) },
        });
      }
      const result = kind === "review" ? toLearnerContestResult(attempt.answersJson) : null;
      if (result && !canReviewContestSnapshot(contest, result)) throw new ContestAttemptUnavailable();
      const transcripts = result && isListeningLearnerEnabled() ? await getContestListeningTranscriptReviews({ attemptId, contestId, userId }, tx) : [];
      return { contest, attempt, now, deadline, transcripts };
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error instanceof ContestAttemptUnavailable) return null;
    throw error;
  }
}

export async function getContestAttemptSummary(contestId: string, userId: string, access: ContestAttemptAccess) {
  try {
    return await prisma.$transaction(async (tx) => {
      const { contest } = await authorizeContestAttempt(tx, contestId, userId, access, { kind: "summary" });
      if (contest.status === "DRAFT" || contest.status === "ARCHIVED") throw new ContestAttemptUnavailable();
      const latest = await tx.contestAttempt.findFirst({
        where: { contestId, userId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, status: true, startedAt: true, deadline: true, submittedAt: true },
      });
      const latestSubmitted = latest?.submittedAt ? latest : latest
        ? await tx.contestAttempt.findFirst({
          where: { contestId, userId, status: { in: ["SUBMITTED", "LATE", "NEEDS_REVIEW"] }, submittedAt: { not: null } },
          orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
          select: { id: true },
        })
        : null;
      return { latest, latestSubmitted };
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error instanceof ContestAttemptUnavailable) return null;
    throw error;
  }
}

export async function createContestAttempt(
  contest: Pick<Contest, "id">, userId: string, access: ContestAttemptAccess = {},
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const { contest: current, now: startedAt } = await authorizeContestAttempt(tx, contest.id, userId, access, { kind: "start" });
      const existing = await tx.contestAttempt.findFirst({
        where: { contestId: contest.id, userId, status: "IN_PROGRESS" },
        orderBy: { startedAt: "desc" },
      });
      if (existing) {
        const deadline = existing.deadline ?? contestDeadline(current, existing.startedAt);
        if (hasTimedContestSnapshot(existing) || !deadline || startedAt < deadline) {
          return { ok: true, attempt: existing } as const;
        }
      }
      const deadline = contestDeadline(current, startedAt);
      const attempt = await tx.contestAttempt.create({
        data: {
          contestId: contest.id, userId, status: "IN_PROGRESS", startedAt,
          questionVersion: contestQuestionVersion(current),
          ...(deadline ? { deadline, draftFields: {} } : {}),
        },
      });
      return { ok: true, attempt } as const;
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error instanceof ContestAttemptUnavailable) return { ok: false, message: error.message } as const;
    throw error;
  }
}

export function scoreContest(
  contest: ContestWithProblems,
  answersByProblem: Record<string, Record<string, unknown>>,
  answersBySection: Record<string, Record<string, unknown>> = {},
) {
  let score = 0;
  let total = 0;
  const sectionScores = new Map<string, { score: number; total: number; needsReview: number }>();

  // Score problem-based questions
  const problems = contest.problems.map((contestProblem) => {
    const problemAnswers = answersByProblem[contestProblem.problemId] ?? {};
    const questionResults = contestProblem.problem.questions.map((question) => {
      const studentAnswer = problemAnswers[question.id] ?? "";
      const checked = checkQuestionAnswer(question, studentAnswer);
      if (!sectionScores.has(contestProblem.section)) {
        sectionScores.set(contestProblem.section, { score: 0, total: 0, needsReview: 0 });
      }
      const sec = sectionScores.get(contestProblem.section)!;
      if (checked.isCorrect === null) {
        sec.needsReview += 1;
      } else {
        total += 1;
        sec.total += 1;
        if (checked.isCorrect) {
          score += 1;
          sec.score += 1;
        }
      }
      return {
        questionId: question.id,
        type: question.type,
        prompt: question.prompt,
        rootWord: question.rootWord,
        studentAnswer,
        isCorrect: checked.isCorrect,
        feedback: checked.feedback,
        correctAnswer: checked.correctAnswer,
        reviewKey: contestProblem.problem.contentStatus === "PUBLISHED" && question.contentStatus === "PUBLISHED"
          ? gradedReviewKey(question, checked.correctAnswer) : undefined,
        presentation: {
          prompt: question.prompt,
          rootWord: question.rootWord,
          passage: question.type.startsWith("LISTENING_") ? null : question.passage,
          options: normalizeLearnerQuestionOptions(question.type, question.options, question.metadata),
        },
      };
    });
    return {
      contestProblemId: contestProblem.id,
      problemId: contestProblem.problemId,
      section: contestProblem.section,
      title: contestProblem.problem.title,
      results: questionResults,
    };
  });

  // Score section-based questions (standalone, not linked to Problem)
  const sectionResults = contest.sections.map((section) => {
    const sectionAnswers = answersBySection[section.id] ?? {};
    const questionResults = section.questions.map((question) => {
      // Cast answerJson to the shape checkQuestionAnswer expects
      const questionWithAnswer = {
        type: question.type,
        options: question.optionsJson as unknown,
        answer: question.answerJson as unknown,
        explanation: question.explanation,
      } as Parameters<typeof checkQuestionAnswer>[0];
      const studentAnswer = sectionAnswers[question.id] ?? "";
      const checked = checkQuestionAnswer(questionWithAnswer, studentAnswer);
      if (!sectionScores.has(section.title)) {
        sectionScores.set(section.title, { score: 0, total: 0, needsReview: 0 });
      }
      const sec = sectionScores.get(section.title)!;
      if (checked.isCorrect === null) {
        sec.needsReview += 1;
      } else {
        total += 1;
        sec.total += 1;
        if (checked.isCorrect) {
          score += 1;
          sec.score += 1;
        }
      }
      return {
        questionId: question.id,
        type: question.type,
        prompt: question.prompt,
        rootWord: question.rootWord,
        studentAnswer,
        isCorrect: checked.isCorrect,
        feedback: checked.feedback,
        correctAnswer: checked.correctAnswer,
        reviewKey: contest.status !== "DRAFT" && contest.status !== "ARCHIVED"
          ? gradedReviewKey(questionWithAnswer, checked.correctAnswer) : undefined,
        presentation: {
          prompt: question.prompt,
          rootWord: question.rootWord,
          passage: question.type.startsWith("LISTENING_") ? null : section.passageText,
          options: normalizeLearnerQuestionOptions(question.type, question.optionsJson, question.metadata),
        },
      };
    });
    return {
      sectionId: section.id,
      sectionTitle: section.title,
      skillType: section.skillType,
      results: questionResults,
    };
  });

  const needsReview =
    problems.some((p) => p.results.some((r) => r.isCorrect === null)) ||
    sectionResults.some((s) => s.results.some((r) => r.isCorrect === null));
  const sectionBreakdown = [...sectionScores.entries()].map(([section, data]) => ({ section, ...data }));
  return {
    score,
    total,
    status: (needsReview ? "NEEDS_REVIEW" : "SUBMITTED") as ContestAttemptStatus,
    answers: answersByProblem,
    answersBySection,
    problems,
    sectionResults,
    sectionBreakdown,
  };
}

type LegacyContestMutationFailure = {
  ok: false;
  kind: "validation" | "unavailable";
  message: string;
};

export type LegacyContestMutationResult =
  | { ok: true; contest: Contest }
  | LegacyContestMutationFailure;

export type LegacyContestMutationInput = {
  title: string;
  slug?: string;
  description?: string | null;
  contestType: ContestType;
  status: ContestStatus;
  visibility: ContestVisibility;
  durationMinutes?: number | null;
  startsAt?: Date | null;
  endsAt?: Date | null;
  sourceName?: string | null;
  rules?: string | null;
  problems: Array<{ problemId: string; section: string; orderIndex: number; points?: number | null }>;
};

export async function createContest(data: LegacyContestMutationInput, userId: string): Promise<LegacyContestMutationResult> {
  const slug = data.slug?.trim() || generateSlug(data.title);
  const schedule = validateLegacyContestSchedule(data);
  if (!schedule.ok) return { ok: false, kind: "validation", message: schedule.message };
  return prisma.$transaction(async (tx) => {
    await requireContentAdminInTransaction(tx, userId);
    const problemIds = data.problems.map((problem) => problem.problemId);
    const published = await shareLockPublishedProblems(tx, problemIds);
    if (published.length !== problemIds.length) {
      return { ok: false, kind: "unavailable", message: "Tài nguyên không tồn tại hoặc không còn khả dụng." };
    }
    const contest = await tx.contest.create({ data: {
      title: data.title.trim(),
      slug,
      description: data.description || null,
      contestType: data.contestType,
      status: data.status,
      visibility: data.visibility,
      durationMinutes: data.durationMinutes,
      startsAt: data.startsAt,
      endsAt: data.endsAt,
      sourceName: data.sourceName || null,
      rules: data.rules || null,
      createdById: userId,
      problems: {
        create: data.problems.map((problem, index) => ({
          problemId: problem.problemId,
          section: problem.section || "Use of English",
          orderIndex: problem.orderIndex ?? index,
          points: problem.points,
        })),
      },
    } });
    return { ok: true, contest };
  });
}

export async function updateContest(contestId: string, data: LegacyContestMutationInput, userId: string): Promise<LegacyContestMutationResult> {
  const slug = data.slug?.trim() || generateSlug(data.title);
  const schedule = validateLegacyContestSchedule(data);
  if (!schedule.ok) return { ok: false, kind: "validation", message: schedule.message };

  // This legacy editor always submits visibility. Invalidate grants on every
  // update so concurrent PRIVATE -> PUBLIC -> PRIVATE transitions cannot reuse
  // an earlier grant. The update and deletion share one transaction.
  return prisma.$transaction(async (tx) => {
    await requireContentAdminInTransaction(tx, userId);
    const locked = await lockContestForAdminMutation(tx, contestId);
    if (!locked) return { ok: false, kind: "unavailable", message: "Tài nguyên không tồn tại hoặc không còn khả dụng." };
    if (locked.hasTimedMock) return { ok: false, kind: "validation", message: TIMED_MOCK_MANIFEST_REQUIRED };
    const standaloneSection = await tx.contestSection.findFirst({
      where: { contestId: locked.id },
      select: { id: true },
    });
    if (standaloneSection) {
      const persisted = await tx.contest.findUnique({
        where: { id: locked.id },
        select: { status: true },
      });
      if (persisted?.status !== "DRAFT" || data.status !== "DRAFT") {
        return {
          ok: false,
          kind: "validation",
          message: "Hãy xuất bản contest có section độc lập từ trình dựng contest.",
        };
      }
    }
    const problemIds = data.problems.map((problem) => problem.problemId);
    const published = await shareLockPublishedProblems(tx, problemIds);
    if (published.length !== problemIds.length) {
      return { ok: false, kind: "unavailable", message: "Tài nguyên không tồn tại hoặc không còn khả dụng." };
    }
    const contest = await tx.contest.update({
      where: { id: locked.id },
      data: {
        title: data.title.trim(),
        slug,
        description: data.description || null,
        contestType: data.contestType,
        status: data.status,
        visibility: data.visibility,
        durationMinutes: data.durationMinutes,
        startsAt: data.startsAt,
        endsAt: data.endsAt,
        sourceName: data.sourceName || null,
        rules: data.rules || null,
        accessCodeUpdatedAt: new Date(),
        problems: {
          deleteMany: {},
          create: data.problems.map((problem, index) => ({
            problemId: problem.problemId,
            section: problem.section || "Use of English",
            orderIndex: problem.orderIndex ?? index,
            points: problem.points,
          })),
        },
      },
    });
    await tx.contestAccessGrant.deleteMany({ where: { contestId: locked.id } });
    return { ok: true, contest };
  });
}

export class ContestSubmissionConflict extends Error {
  constructor(message = "Lượt làm đang thay đổi. Vui lòng tải lại để kiểm tra kết quả trước khi nộp lại.") {
    super(message);
    this.name = "ContestSubmissionConflict";
  }
}

export async function submitContestAttempt(
  contest: Pick<Contest, "id">,
  attemptId: string,
  userId: string,
  answersByProblem: Record<string, Record<string, unknown>>,
  answersBySection: Record<string, Record<string, unknown>> = {},
  timing?: TimedContestOperation,
  access: ContestAttemptAccess = {},
  formEntries?: Iterable<readonly [string, FormDataEntryValue]>,
  settlement = false,
  presentedVersion?: string | null,
) {
  let result: ContestAttempt;
  try {
    result = await prisma.$transaction(async (tx) => {
      const { contest: current, attempt, deadline, now } = await authorizeContestAttempt(
        tx, contest.id, userId, access, { kind: settlement ? "settle" : "submit", attemptId },
      );
      if (!attempt) throw new ContestAttemptUnavailable();
      if (attempt.status !== "IN_PROGRESS") {
        if (deadline || attempt.status === "CONTENT_CHANGED") return attempt;
        throw new ContestAttemptUnavailable("Lượt làm này đã nộp.");
      }
      if (timing && timing.operation !== "read" && !deadline) throw new ContestAttemptUnavailable();
      const expired = Boolean(deadline && now >= deadline);
      const hasSnapshot = hasTimedContestSnapshot(attempt);
      if (!hasSnapshot && (expired || (timing && !!deadline))) throw new ContestSnapshotUnavailable();
      const version = hasSnapshot || attempt.questionVersion || formEntries ? contestQuestionVersion(current) : undefined;
      if ((hasSnapshot || attempt.questionVersion) && attempt.questionVersion !== version) {
        // The contest lock serializes this transition with saves and settlement.
        return tx.contestAttempt.update({ where: { id: attempt.id }, data: { status: "CONTENT_CHANGED" } });
      }
      if (timing?.operation === "read" && !deadline) return attempt;
      if ((!deadline && !attempt.questionVersion) ||
          (formEntries && !expired && presentedVersion !== version)) {
        throw new ContestSubmissionConflict("Vui lòng mở lại đề trước khi nộp bài.");
      }
      const drafts = contestDraftFields(attempt.draftFields);

      if (timing && !expired) {
        if (timing.operation === "read") return attempt;
        if (timing.version !== version || timing.revision !== attempt.draftRevision) return attempt;
        const problemQuestions = new Map(current.problems.map(({ problem }) => [problem.id, new Set(problem.questions.map(({ id }) => id))]));
        const sectionQuestions = new Map(current.sections.map(({ id, questions }) => [id, new Set(questions.map((question) => question.id))]));
        const allowedFields = new Set([
          ...[...problemQuestions].flatMap(([id, ids]) => [...ids].map((qid) => "answer:" + id + ":" + qid)),
          ...[...sectionQuestions].flatMap(([id, ids]) => [...ids].map((qid) => "sectionAnswer:" + id + ":" + qid)),
        ]);
        for (const [name, value] of Object.entries(timing.fields)) {
          if (allowedFields.has(name)) drafts[name] = value;
        }
        if (Buffer.byteLength(JSON.stringify(drafts), "utf8") > 64_000) throw new Error("Dữ liệu bài làm quá lớn.");
        if (timing.operation === "save") {
          return tx.contestAttempt.update({
            where: { id: attempt.id }, data: { deadline, questionVersion: version, draftFields: drafts, draftRevision: { increment: 1 } },
          });
        }
      }

      const entries = hasSnapshot && (expired || timing) ? Object.entries(drafts) : formEntries;
      if (entries) {
        const parsed = parseContestAnswerEntries(entries, {
          problemQuestions: new Map(current.problems.map(({ problem }) => [problem.id, new Set(problem.questions.map(({ id }) => id))])),
          sectionQuestions: new Map(current.sections.map(({ id, questions }) => [id, new Set(questions.map((question) => question.id))])),
        });
        answersByProblem = parsed.answersByProblem;
        answersBySection = parsed.answersBySection;
      }
      const scored = scoreContest(current, answersByProblem, answersBySection);
      const submittedAt = expired && deadline ? deadline : now;
      const status: ContestAttemptStatus = !deadline && current.endsAt && current.endsAt < now ? "LATE" : scored.status;

      // Conditional claim preserves the existing single-winner semantics.
      await claimSingleWinner(async () => {
        const updated = await tx.contestAttempt.updateMany({
          where: {
            id: attemptId,
            contestId: contest.id,
            userId,
            status: "IN_PROGRESS",
          },
          data: {
            status,
            submittedAt,
            ...(hasSnapshot ? { deadline, questionVersion: version, draftFields: Prisma.DbNull } : {}),
            score: scored.score,
            total: scored.total,
            timeSpentSeconds: Math.max(0, Math.round((submittedAt.getTime() - attempt.startedAt.getTime()) / 1000)),
            answersJson: toJson(toStoredContestAttemptResult(scored, hasListeningContest(current))),
          },
        });
        return updated.count;
      }, "Lượt làm này đã nộp.");

      return tx.contestAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    // The post-lock statements must use a fresh snapshot even when revocation
    // deleted only the grant and did not update the locked Contest row.
    }, { isolationLevel: "ReadCommitted" });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") throw new ContestSubmissionConflict();
    throw error;
  }
  await recordSubmissionActivity(userId, "contest", result?.submittedAt);
  return result;
}

export async function settleExpiredContests() {
  const rows = await prisma.$queryRaw<{ id: string; contestId: string; userId: string }[]>`
    SELECT "id", "contestId", "userId" FROM "ContestAttempt"
    WHERE "status" = 'IN_PROGRESS' AND "deadline" <= timezone('UTC', clock_timestamp())
      AND EXISTS (SELECT 1 FROM "Contest" c WHERE c."id" = "ContestAttempt"."contestId"
        AND c."visibility" <> 'PRIVATE' AND c."status" NOT IN ('DRAFT', 'ARCHIVED'))
      AND NOT EXISTS (
        SELECT 1 FROM "ContestProblem" cp JOIN "Problem" p ON p."id" = cp."problemId"
        WHERE cp."contestId" = "ContestAttempt"."contestId" AND (
          p."contentStatus" <> 'PUBLISHED' OR
          NOT EXISTS (SELECT 1 FROM "Question" q WHERE q."problemId" = p."id") OR
          EXISTS (SELECT 1 FROM "Question" q WHERE q."problemId" = p."id" AND q."contentStatus" <> 'PUBLISHED')
        )
      )
      AND jsonb_typeof("draftFields") = 'object'
    ORDER BY "deadline", "startedAt" LIMIT 20`;
  let settled = 0;
  for (const row of rows) {
    try {
      const attempt = await submitContestAttempt({ id: row.contestId }, row.id, row.userId, {}, {}, { operation: "read" }, {}, undefined, true);
      if (attempt.status !== "IN_PROGRESS") settled++;
    } catch (error) {
      if (!(error instanceof ContestAttemptUnavailable)) console.error("TIMED_CONTEST_SETTLEMENT_FAILED");
    }
  }
  return settled;
}
