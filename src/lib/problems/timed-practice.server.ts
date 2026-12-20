import "server-only";

import { type Prisma, type TimedPracticeAttempt } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { gymLevelForPractice, gymPracticeProblemWhere, gymQuestionUnavailable } from "@/lib/gym/publication";
import { getAuthSecret } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { ListeningLearnerUnavailableError, requireLearnerProblemsAvailable } from "@/lib/listening-learner-access";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import { persistProblemSubmission } from "@/lib/problems/persist-submission";
import { recordGymActivity, type DailyChallengeSubmission } from "@/lib/daily-challenge/service";
import { isTimedPractice, type PracticeAttemptOperation, type PracticeAttemptState } from "@/lib/problems/timed-practice";
import { PracticeSubmissionInputError, PRACTICE_INPUT_LIMITS, requireAnswerKeysBelongToQuestions, requireSupportedQuestionAnswerShapes } from "@/lib/security/submission-input";

type Transaction = Prisma.TransactionClient;
export class TimedPracticeUnavailable extends Error {}

async function readClock(tx: Transaction) {
  const [clock] = await tx.$queryRaw<{ now: Date }[]>`SELECT timezone('UTC', clock_timestamp()) AS "now"`;
  return clock.now;
}

async function loadQuestions(tx: Transaction, problemId: string) {
  return tx.question.findMany({
    where: { problemId, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED" } },
    orderBy: { orderIndex: "asc" },
  });
}

function state(row: TimedPracticeAttempt, now: Date): PracticeAttemptState {
  if (row.submissionId) return { kind: "submitted", id: row.id, submissionId: row.submissionId };
  if (row.closedAt) return { kind: "changed", id: row.id };
  return { kind: "active", id: row.id, deadline: row.deadline.toISOString(), serverTime: now.toISOString(), revision: row.revision, answers: row.answers as Record<string, unknown> };
}

async function closeAttempt(tx: Transaction, row: TimedPracticeAttempt, at: Date, answers: Record<string, unknown>) {
  const questions = await loadQuestions(tx, row.problemId);
  let available = questions.length > 0 && practiceQuestionSetVersion(questions, getAuthSecret()) === row.questionSetVersion;
  if (available) {
    try {
      await requireLearnerProblemsAvailable(tx, [row.problemId]);
    } catch (error) {
      if (!(error instanceof ListeningLearnerUnavailableError)) throw error;
      available = false;
    }
  }
  const saved = available
    ? await persistProblemSubmission(tx, {
      userId: row.userId, problemId: row.problemId, questions, answers,
      submissionId: "timed_practice_" + row.id, submittedAt: at,
    }) : null;
  const closed = await tx.timedPracticeAttempt.update({
    where: { id: row.id },
    data: { closedAt: at, submissionId: available ? "timed_practice_" + row.id : null, ...(available ? { answers: {} } : {}) },
  });
  return { closed, submission: saved?.submission };
}

export async function updateTimedPractice(userId: string, problemId: string, input: PracticeAttemptOperation): Promise<PracticeAttemptState> {
  let submission: (DailyChallengeSubmission & { createdAt: Date }) | undefined;
  const result = await prisma.$transaction(async (tx): Promise<PracticeAttemptState> => {
    if (input.operation === "start") {
      const startKey = "timed-practice:" + userId + ":" + problemId;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${startKey}, 0))::text`;
    }
    let [row] = await tx.$queryRaw<TimedPracticeAttempt[]>`
      SELECT * FROM "TimedPracticeAttempt" WHERE "userId" = ${userId} AND "problemId" = ${problemId} FOR UPDATE`;
    const now = await readClock(tx);
    if (row && !row.closedAt && now >= row.deadline) {
      const completed = await closeAttempt(tx, row, row.deadline, row.answers as Record<string, unknown>);
      row = completed.closed;
      submission = completed.submission;
    }

    if (input.operation === "read") return row ? state(row, now) : { kind: "ready" };
    if (input.operation === "start") {
      if (row && (!row.closedAt || row.id !== input.previousId)) return state(row, now);
      const problem = await tx.problem.findFirst({
        where: { id: problemId, contentStatus: "PUBLISHED", ...gymPracticeProblemWhere },
        select: { skillType: true, estimatedMinutes: true, gymLevel: true, problemTopics: { select: { topic: { select: { name: true } } } } },
      });
      if (!problem || !isTimedPractice(problem.skillType, problem.estimatedMinutes)) throw new TimedPracticeUnavailable();
      await requireLearnerProblemsAvailable(tx, [problemId]);
      const questions = await loadQuestions(tx, problemId);
      const level = gymLevelForPractice(problem.gymLevel, problem.problemTopics?.map(({ topic }) => topic.name) ?? [], questions);
      if (!questions.length || gymQuestionUnavailable(questions, level) ||
        practiceQuestionSetVersion(questions, getAuthSecret()) !== input.version) throw new TimedPracticeUnavailable();
      const answers = input.answers ?? {};
      requireAnswerKeysBelongToQuestions(answers, questions.map(({ id }) => id));
      requireSupportedQuestionAnswerShapes(answers, questions);
      const startedAt = await readClock(tx);
      const data = { id: randomUUID(), questionSetVersion: input.version, startedAt,
        deadline: new Date(startedAt.getTime() + problem.estimatedMinutes! * 60_000),
        revision: 0, answers: answers as Prisma.InputJsonObject, closedAt: null, submissionId: null };
      row = row
        ? await tx.timedPracticeAttempt.update({ where: { id: row.id }, data })
        : await tx.timedPracticeAttempt.create({ data: { ...data, userId, problemId } });
      return state(row, startedAt);
    }
    if (!row || row.id !== input.id) throw new TimedPracticeUnavailable();
    if (row.closedAt || row.revision !== input.revision) return state(row, now);

    const questions = await loadQuestions(tx, problemId);
    if (!questions.length || practiceQuestionSetVersion(questions, getAuthSecret()) !== row.questionSetVersion) {
      const invalidated = await closeAttempt(tx, row, now, {});
      return state(invalidated.closed, now);
    }
    await requireLearnerProblemsAvailable(tx, [problemId]);
    requireAnswerKeysBelongToQuestions(input.answers, questions.map(({ id }) => id));
    requireSupportedQuestionAnswerShapes(input.answers, questions);
    const answers = { ...row.answers as Record<string, unknown>, ...input.answers };
    if (Buffer.byteLength(JSON.stringify(answers), "utf8") > PRACTICE_INPUT_LIMITS.maxAnswersBytes) throw new PracticeSubmissionInputError();
    if (input.operation === "submit") {
      const completed = await closeAttempt(tx, row, now, answers);
      submission = completed.submission;
      return state(completed.closed, now);
    }
    row = await tx.timedPracticeAttempt.update({
      where: { id: row.id },
      data: { answers: answers as Prisma.InputJsonObject, revision: { increment: 1 } },
    });
    return state(row, now);
  }, { timeout: 12_000 });
  if (submission) {
    await recordGymActivity(userId, submission.createdAt, [submission]);
  } else if (input.operation === "submit" && result.kind === "submitted") {
    try {
      const saved = await prisma.submission.findFirst({
        where: { id: result.submissionId, userId, problemId },
        select: { id: true, problemId: true, score: true, total: true, createdAt: true },
      });
      if (saved) await recordGymActivity(userId, saved.createdAt, [saved]);
    } catch {
      console.warn("TIMED_PRACTICE_ACTIVITY_UNAVAILABLE");
    }
  }
  return result;
}

export async function settleExpiredPractice() {
  const rows = await prisma.$queryRaw<Pick<TimedPracticeAttempt, "userId" | "problemId">[]>`
    SELECT "userId", "problemId" FROM "TimedPracticeAttempt"
    WHERE "closedAt" IS NULL AND "deadline" <= timezone('UTC', clock_timestamp())
    ORDER BY "deadline" LIMIT 20`;
  let settled = 0;
  for (const row of rows) {
    try {
      const current = await updateTimedPractice(row.userId, row.problemId, { operation: "read" });
      if (current.kind === "submitted" || current.kind === "changed") settled++;
    } catch {
      console.error("TIMED_PRACTICE_SETTLEMENT_FAILED");
    }
  }
  return settled;
}
