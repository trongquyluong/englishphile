import { getAuthSecret } from "@/lib/config";
import { questionSetVersion } from "@/lib/question-set-version";
import { parseContestAnswerEntries } from "@/lib/security/submission-input";
import { openingContestSlug } from "@/lib/timed-mock/feature";
import { Prisma, type Contest, type ContestAttempt, type ContestAttemptStatus, type ContestStatus, type ContestType, type ContestVisibility } from "@prisma/client";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { toStoredContestAttemptResult } from "@/lib/dto/contest-attempt";
import { generateSlug } from "@/lib/import/duplicates";
import { prisma } from "@/lib/prisma";
import {
  evaluateLockedContestStart,
  getContestAvailabilityDecision,
  type LockedContestStartSnapshot,
} from "@/lib/security/contest-start-decision";
import { claimSingleWinner } from "@/lib/security/replay-guard";
import { lockContestForAdminMutation, shareLockPublishedProblems, TIMED_MOCK_MANIFEST_REQUIRED } from "@/lib/admin/mutation-locks";
import { requireContentAdminInTransaction } from "@/lib/auth/content-admin-transaction";
import { contestListeningBoundarySelect, hasListeningContest, isListeningLearnerEnabled } from "@/lib/listening-learner-access";

export type ContestWithProblems = Prisma.ContestGetPayload<{
  include: {
    problems: {
      include: {
        problem: {
          include: {
            questions: { orderBy: { orderIndex: "asc" } };
          };
        };
      };
    };
    sections: {
      include: {
        questions: { orderBy: { orderIndex: "asc" } };
      };
      orderBy: { orderIndex: "asc" };
    };
  };
}>;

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

export async function findContestByIdOrSlug(idOrSlug: string) {
  const contest = await prisma.contest.findFirst({
    where: { slug: { not: openingContestSlug }, OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: {
      timedMockPaper: { select: { contestId: true } },
      problems: {
        orderBy: { orderIndex: "asc" },
        include: {
          problem: {
            include: {
              questions: { orderBy: { orderIndex: "asc" } },
            },
          },
        },
      },
      sections: {
        include: {
          questions: { orderBy: { orderIndex: "asc" } },
        },
        orderBy: { orderIndex: "asc" },
      },
    },
  });
  if (contest && !isListeningLearnerEnabled() && hasListeningContest(contest)) return null;
  return contest;
}

export async function createContestAttempt(
  contest: Pick<Contest, "id">,
  userId: string,
  access: { grantId?: string | null; bypassPrivateAccess?: boolean } = {},
) {
  const lockKey = `contest-attempt:${contest.id}:${userId}`;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw<Array<{ locked: string }>>`
      SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))::text AS "locked"
    `;
    const lockedContests = await tx.$queryRaw<(LockedContestStartSnapshot & Pick<Contest, "durationMinutes" | "slug">)[]>`
      SELECT "id", "contestType", "status", "startsAt", "endsAt", "visibility", "accessCodeUpdatedAt", "durationMinutes", "slug"
      FROM "Contest"
      WHERE "id" = ${contest.id}
      FOR UPDATE
    `;
    const lockedContest = lockedContests[0];
    if (!lockedContest) {
      return { ok: false, message: "Không tìm thấy contest." } as const;
    }

    if (!isListeningLearnerEnabled()) {
      const current = await tx.contest.findUnique({ where: { id: lockedContest.id }, select: contestListeningBoundarySelect });
      if (!current || hasListeningContest(current)) return { ok: false, message: "Contest không khả dụng." } as const;
    }

    const [problemRows, sectionRows, grantRecord] = await Promise.all([
      tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ContestProblem"
        WHERE "contestId" = ${lockedContest.id}
        LIMIT 1
        FOR SHARE
      `,
      tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ContestSection"
        WHERE "contestId" = ${lockedContest.id}
        LIMIT 1
        FOR SHARE
      `,
      access.grantId
        ? tx.contestAccessGrant.findUnique({
            where: { id: access.grantId },
            select: { userId: true, contestId: true, expiresAt: true, createdAt: true },
          })
        : Promise.resolve(null),
    ]);

    const decision = evaluateLockedContestStart(lockedContest, {
      userId,
      now: new Date(),
      hasContent: problemRows.length > 0 || sectionRows.length > 0,
      bypassPrivateAccess: access.bypassPrivateAccess === true,
      grant: grantRecord
        ? {
            ...grantRecord,
            contest: {
              id: lockedContest.id,
              accessCodeUpdatedAt: lockedContest.accessCodeUpdatedAt,
            },
          }
        : null,
    });
    if (!decision.allowed) return { ok: false, message: decision.message } as const;

    const existing = await tx.contestAttempt.findFirst({
      where: { contestId: contest.id, userId, status: "IN_PROGRESS" },
      orderBy: { startedAt: "desc" },
    });
    const startedAt = new Date();
    if (existing) {
      const deadline = existing.deadline ?? contestDeadline(lockedContest, existing.startedAt);
      if (hasTimedContestSnapshot(existing) || !deadline || startedAt < deadline) {
        return { ok: true, attempt: existing } as const;
      }
    }
    const deadline = contestDeadline(lockedContest, startedAt);
    const attempt = await tx.contestAttempt.create({
      data: {
        contestId: contest.id,
        userId,
        status: "IN_PROGRESS",
        ...(deadline ? { startedAt, deadline, draftFields: {} } : {}),
      },
    });
    return { ok: true, attempt } as const;
  });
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
  constructor() {
    super("Lượt làm đang thay đổi. Vui lòng tải lại để kiểm tra kết quả trước khi nộp lại.");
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
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Contest" WHERE "id" = ${contest.id} FOR UPDATE
      `;
      if (!locked.length) throw new Error("Contest không khả dụng.");
      const current = await tx.contest.findUnique({
        where: { id: contest.id },
        include: {
          problems: { orderBy: { orderIndex: "asc" }, include: { problem: { include: { questions: { orderBy: { orderIndex: "asc" } } } } } },
          sections: { orderBy: { orderIndex: "asc" }, include: { questions: { orderBy: { orderIndex: "asc" } } } },
        },
      });
      if (!current || (!isListeningLearnerEnabled() && hasListeningContest(current))) throw new Error("Contest không khả dụng.");
      const attempt = await tx.contestAttempt.findFirst({
        where: { id: attemptId, contestId: contest.id, userId },
      });
      if (!attempt) throw new Error("Không tìm thấy lượt làm contest.");
      const deadline = attempt.deadline ?? contestDeadline(current, attempt.startedAt);
      if (attempt.status !== "IN_PROGRESS") {
        if (deadline) return attempt;
        throw new Error("Lượt làm này đã nộp.");
      }
      let now = new Date();
      if (deadline) {
        // Sample database time after the contest lock. A request waiting on
        // an earlier save cannot receive credit using its client timestamp.
        const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT timezone('UTC', clock_timestamp()) AS "now"`;
        now = clock.now;
      }
      if (timing && !deadline) throw new Error("Lượt làm không có giới hạn thời gian.");
      const expired = Boolean(deadline && now >= deadline);
      const hasSnapshot = hasTimedContestSnapshot(attempt);
      if (!hasSnapshot && (timing || expired)) throw new ContestSnapshotUnavailable();
      const version = hasSnapshot ? contestQuestionVersion(current) : undefined;
      const versionChanged = Boolean(attempt.questionVersion && attempt.questionVersion !== version);
      const drafts = contestDraftFields(attempt.draftFields);

      if (timing && !expired) {
        if (timing.operation === "read") {
          if (attempt.deadline && attempt.questionVersion) return attempt;
          return tx.contestAttempt.update({ where: { id: attempt.id }, data: { deadline, questionVersion: version } });
        }
        if (versionChanged || timing.version !== version || timing.revision !== attempt.draftRevision) return attempt;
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

      if (!deadline && current.status === "ARCHIVED" && current.slug === openingContestSlug &&
          !canFinishArchivedContest(current, attempt.startedAt, now)) throw new Error("Lượt làm đã hết giờ.");

      if (hasSnapshot && (expired || timing || versionChanged)) {
        const parsed = parseContestAnswerEntries(versionChanged ? [] : Object.entries(drafts), {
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
            answersJson: toJson(toStoredContestAttemptResult(scored)),
          },
        });
        return updated.count;
      }, "Lượt làm này đã nộp.");

      return tx.contestAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    }, { isolationLevel: timing ? "ReadCommitted" : "Serializable" });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2034") throw new ContestSubmissionConflict();
    throw error;
  }
}

export async function settleExpiredContests() {
  const rows = await prisma.$queryRaw<{ id: string; contestId: string; userId: string }[]>`
    SELECT "id", "contestId", "userId" FROM "ContestAttempt"
    WHERE "status" = 'IN_PROGRESS' AND "deadline" <= timezone('UTC', clock_timestamp())
      AND jsonb_typeof("draftFields") = 'object'
    ORDER BY "deadline", "startedAt" LIMIT 20`;
  let settled = 0;
  for (const row of rows) {
    try {
      const attempt = await submitContestAttempt({ id: row.contestId }, row.id, row.userId, {}, {}, { operation: "read" });
      if (attempt.status !== "IN_PROGRESS") settled++;
    } catch {
      console.error("TIMED_CONTEST_SETTLEMENT_FAILED");
    }
  }
  return settled;
}
