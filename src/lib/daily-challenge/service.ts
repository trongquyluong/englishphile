import { Prisma, type Submission } from "@prisma/client";
import { gymLevelForPractice, gymPracticeProblemWhere, gymQuestionUnavailable } from "@/lib/gym/publication";
import { hasListeningContent } from "@/lib/listening-learner-access";
import { formatProblemDisplayTitle } from "@/lib/problems/presentation";
import { prisma } from "@/lib/prisma";
import { dateInVietnam, shiftDate, vietnamMidnight } from "@/lib/streak/logic";
import { recordSubmissionActivity } from "@/lib/streak/service";
import { rankDailyProblems } from "./logic";
import type { DailyChallengeSummary } from "./types";

const eligibleProblemWhere = {
  ...gymPracticeProblemWhere,
  contentStatus: "PUBLISHED",
  skillType: { notIn: ["WRITING", "LISTENING"] },
  questions: { some: { contentStatus: "PUBLISHED" } },
} satisfies Prisma.ProblemWhereInput;

async function usableProblem(id: string) {
  const problem = await prisma.problem.findFirst({
    where: { id, ...eligibleProblemWhere },
    select: {
      slug: true, title: true, difficulty: true, skillType: true, questionType: true,
      estimatedMinutes: true, gymLevel: true,
      problemTopics: { select: { topic: { select: { name: true } } } },
      questions: { select: {
        skillType: true, type: true, contentStatus: true, metadata: true, prompt: true, options: true, answer: true,
      } },
    },
  });
  if (!problem || hasListeningContent(problem, problem.questions)) return null;
  const visibleQuestions = problem.questions.filter((question) => question.contentStatus === "PUBLISHED");
  const level = gymLevelForPractice(problem.gymLevel, problem.problemTopics.map(({ topic }) => topic.name), visibleQuestions);
  if (!visibleQuestions.length || gymQuestionUnavailable(visibleQuestions, level)) return null;
  const { slug, difficulty, skillType, estimatedMinutes } = problem;
  return { slug, title: formatProblemDisplayTitle(problem), difficulty, skillType, estimatedMinutes };
}

async function loadExisting(challenge: { challengeDate: string; problemId: string }) {
  const problem = await usableProblem(challenge.problemId);
  return problem ? { ...challenge, problem } : null;
}

export async function getOrCreateDailyChallenge(date: Date | string = new Date()) {
  const challengeDate = typeof date === "string" ? date : dateInVietnam(date);
  if (typeof date === "string" && dateInVietnam(vietnamMidnight(date)) !== date) {
    throw new RangeError("Daily challenge date must be a Vietnam calendar date (YYYY-MM-DD)");
  }
  const where = { challengeDate };
  const select = { challengeDate: true, problemId: true };
  const existing = await prisma.dailyChallenge.findUnique({ where, select });
  if (existing) return loadExisting(existing);

  const [candidates, recent] = await Promise.all([
    prisma.problem.findMany({
      where: eligibleProblemWhere,
      select: { id: true, skillType: true, estimatedMinutes: true },
    }),
    prisma.dailyChallenge.findMany({
      where: { challengeDate: { gte: shiftDate(challengeDate, -30), lt: challengeDate } },
      orderBy: { challengeDate: "desc" },
      select: { problemId: true, challengeDate: true, problem: { select: { skillType: true } } },
    }),
  ]);
  const recentIds = recent.map(({ problemId }) => problemId);
  const yesterdaySkill = recent[0]?.challengeDate === shiftDate(challengeDate, -1) ? recent[0].problem.skillType : null;
  for (const candidate of rankDailyProblems(candidates, challengeDate, recentIds, yesterdaySkill)) {
    const problem = await usableProblem(candidate.id);
    if (!problem) continue;
    try {
      const created = await prisma.dailyChallenge.create({ data: { challengeDate, problemId: candidate.id }, select });
      return { ...created, problem };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      const winner = await prisma.dailyChallenge.findUniqueOrThrow({ where, select });
      return loadExisting(winner);
    }
  }
  return null;
}

export async function getDailyChallengeSummary(userId?: string): Promise<DailyChallengeSummary> {
  const now = new Date();
  const today = dateInVietnam(now);
  const current = await getOrCreateDailyChallenge(today);
  const [completedCount, completion] = current ? await Promise.all([
    prisma.dailyChallengeCompletion.count({ where: { challengeDate: today } }),
    userId ? prisma.dailyChallengeCompletion.findUnique({
      where: { userId_challengeDate: { userId, challengeDate: today } },
      select: { score: true, total: true },
    }) : null,
  ]) : [0, null] as const;
  return {
    challengeDate: today,
    challenge: current?.problem ?? null,
    completedCount, completion,
    nextResetAt: vietnamMidnight(shiftDate(today, 1)).toISOString(),
    serverNow: new Date().toISOString(),
  };
}

export type DailyChallengeSubmission = Pick<Submission, "id" | "problemId" | "score" | "total">;

export async function recordDailyChallengeCompletion(
  userId: string,
  completedAt: Date,
  submissions: readonly DailyChallengeSubmission[],
) {
  if (!submissions.length) return;
  const challengeDate = dateInVietnam(completedAt);
  const today = dateInVietnam(new Date());
  // A delayed timer settlement can finish an assigned challenge from a past day.
  const challenge = challengeDate === today
    ? await getOrCreateDailyChallenge(challengeDate)
    : await prisma.dailyChallenge.findUnique({ where: { challengeDate }, select: { problemId: true } });
  const submission = challenge && submissions.find(({ problemId }) => problemId === challenge.problemId);
  if (!submission) return;
  const where = { userId_challengeDate: { userId, challengeDate } };
  try {
    await prisma.dailyChallengeCompletion.upsert({
      where,
      create: { userId, challengeDate, submissionId: submission.id, score: submission.score, total: submission.total, completedAt },
      update: {},
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
    await prisma.dailyChallengeCompletion.findUniqueOrThrow({ where, select: { id: true } });
  }
}

export async function recordGymActivity(
  userId: string,
  completedAt: Date | null | undefined,
  submissions: readonly DailyChallengeSubmission[],
) {
  if (!completedAt) return;
  await Promise.all([
    recordSubmissionActivity(userId, "gym", completedAt),
    recordDailyChallengeCompletion(userId, completedAt, submissions).catch(() => {
      // A committed Gym submission remains successful if activity tracking fails.
      console.warn("DAILY_CHALLENGE_COMPLETION_UNAVAILABLE");
    }),
  ]);
}
