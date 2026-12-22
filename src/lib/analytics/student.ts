import { gymPracticeProblemWhere } from "@/lib/gym/publication";
import type { Prisma, SkillType } from "@prisma/client";
import { cache } from "react";
import { learnerFeedbackForCorrectness } from "@/lib/dto/submission";
import { difficultyOrder, skillLabels, skillOrder } from "@/lib/labels";
import { prisma } from "@/lib/prisma";
import { addAnswer, emptyBucket, finalizeBucket, percent, recommendedAction, skillDisplayName } from "./shared";

export type StudentSkillStat = ReturnType<typeof finalizeBucket> & {
  skillType: SkillType;
  label: string;
};

export type StudentTopicStat = ReturnType<typeof finalizeBucket> & {
  topicId: string;
  topicName: string;
  topicSlug: string;
  recommendedAction: string;
};

export const visibleHistoryProblemWhere = {
  ...gymPracticeProblemWhere,
  contentStatus: "PUBLISHED",
  questions: { some: { contentStatus: "PUBLISHED" } },
} satisfies Prisma.ProblemWhereInput;

const visibleHistoryQuestionWhere = {
  contentStatus: "PUBLISHED",
  problem: visibleHistoryProblemWhere,
} satisfies Prisma.QuestionWhereInput;

export async function getRecentStudentSubmissions(userId: string, take: number, skillType?: SkillType) {
  return prisma.$transaction(async (tx) => {
    const attempts = await tx.submission.findMany({
      where: { userId, ...(skillType ? { problem: { skillType } } : {}) },
      select: { id: true, problemId: true, status: true, mode: true, score: true, total: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take,
    });
    if (!attempts.length) return [];
    const visible = await tx.problem.findMany({
      where: { id: { in: attempts.map(({ problemId }) => problemId) }, ...visibleHistoryProblemWhere },
      select: { id: true, title: true, slug: true },
    });
    const byId = new Map(visible.map(({ id, ...problem }) => [id, problem]));
    return attempts.map(({ problemId, ...attempt }) => ({ ...attempt, problem: byId.get(problemId) ?? null }));
  }, { isolationLevel: "RepeatableRead" });
}

const manualGradeSelect = { correctness: true, score: true, maxScore: true } as const;

export async function getStudentOverview(userId: string) {
  const [statuses, submissions, answers, totalSubmissions] = await Promise.all([
    prisma.userProblemStatus.findMany({ where: { userId }, select: { status: true } }),
    getRecentStudentSubmissions(userId, 12),
    prisma.submissionAnswer.findMany({
      where: { submission: { userId } },
      select: { isCorrect: true, createdAt: true, manualGrade: { select: manualGradeSelect } },
    }),
    prisma.submission.count({ where: { userId } }),
  ]);

  const bucket = emptyBucket();
  answers.forEach((answer) => addAnswer(bucket, answer));
  const recentProgress = submissions.map((submission) => ({
    id: submission.id,
    problemTitle: submission.problem?.title ?? null,
    problemSlug: submission.problem?.slug ?? null,
    status: submission.status,
    score: submission.score,
    total: submission.total,
    createdAt: submission.createdAt,
  }));

  const trendMap = new Map<string, { total: number; wrong: number }>();
  for (const answer of answers) {
    const day = answer.createdAt.toISOString().slice(0, 10);
    const current = trendMap.get(day) ?? { total: 0, wrong: 0 };
    const contribution = answer.manualGrade
      ? answer.manualGrade.correctness === "INCORRECT" || answer.manualGrade.correctness === "NEEDS_REVISION"
      : answer.isCorrect === false;
    if (answer.isCorrect !== null || answer.manualGrade) {
      current.total += 1;
      if (contribution) current.wrong += 1;
    }
    trendMap.set(day, current);
  }

  return {
    attemptedProblems: statuses.length,
    solvedProblems: statuses.filter((status) => status.status === "SOLVED").length,
    totalSubmissions,
    questionsNeedingReview: bucket.needsReview,
    answerStats: finalizeBucket(bucket),
    recentProgress,
    wrongAnswerTrends: [...trendMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([date, value]) => ({ date, ...value })),
  };
}

export const getStudentSkillStats = cache(async (userId: string): Promise<StudentSkillStat[]> => {
  const answers = await prisma.submissionAnswer.findMany({
    where: { submission: { userId } },
    select: { isCorrect: true, manualGrade: { select: manualGradeSelect }, question: { select: { skillType: true } } },
  });
  const buckets = new Map<SkillType, ReturnType<typeof emptyBucket>>();
  skillOrder.forEach((skill) => buckets.set(skill, emptyBucket()));

  answers.forEach((answer) => {
    const bucket = buckets.get(answer.question.skillType) ?? emptyBucket();
    addAnswer(bucket, answer);
    buckets.set(answer.question.skillType, bucket);
  });

  return skillOrder.map((skillType) => ({
    skillType,
    label: skillDisplayName(skillType),
    ...finalizeBucket(buckets.get(skillType) ?? emptyBucket()),
  }));
});

export async function getStudentTopicStats(userId: string): Promise<StudentTopicStat[]> {
  const answers = await prisma.submissionAnswer.findMany({
    where: { submission: { userId }, question: visibleHistoryQuestionWhere },
    select: {
      isCorrect: true,
      manualGrade: { select: manualGradeSelect },
      question: { select: { problem: { select: { problemTopics: {
        select: { topic: { select: { id: true, name: true, slug: true } } },
      } } } } },
    },
  });
  const buckets = new Map<string, ReturnType<typeof emptyBucket> & { topicName: string; topicSlug: string }>();

  answers.forEach((answer) => {
    answer.question.problem.problemTopics.forEach(({ topic }) => {
      const bucket = buckets.get(topic.id) ?? { ...emptyBucket(), topicName: topic.name, topicSlug: topic.slug };
      addAnswer(bucket, answer);
      buckets.set(topic.id, bucket);
    });
  });

  return [...buckets.entries()]
    .map(([topicId, bucket]) => {
      const stat = finalizeBucket(bucket);
      return {
        topicId,
        topicName: bucket.topicName,
        topicSlug: bucket.topicSlug,
        recommendedAction: recommendedAction(stat.accuracy, stat.attempted, `topic ${bucket.topicName}`),
        ...stat,
      };
    })
    .sort((a, b) => {
      if (a.accuracy === null && b.accuracy === null) return b.attempted - a.attempted;
      if (a.accuracy === null) return 1;
      if (b.accuracy === null) return -1;
      return a.accuracy - b.accuracy;
    });
}

export async function getStudentWrongQuestionStats(userId: string, take = 8, skillType?: SkillType) {
  return prisma.$transaction(async (tx) => {
    const wrongAnswers = await tx.submissionAnswer.findMany({
      where: {
        submission: { userId },
        ...(skillType ? { question: { skillType } } : {}),
        OR: [
          { isCorrect: false },
          { manualGrade: { correctness: { in: ["INCORRECT", "NEEDS_REVISION"] } } },
        ],
      },
      select: { id: true, questionId: true, submissionId: true, studentAnswer: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take,
    });
    if (!wrongAnswers.length) return [];
    const visible = await tx.question.findMany({
      where: { id: { in: wrongAnswers.map(({ questionId }) => questionId) }, ...visibleHistoryQuestionWhere },
      select: {
        id: true, skillType: true, difficulty: true, type: true, prompt: true, rootWord: true,
        problem: { select: {
          id: true, title: true, slug: true, problemTopics: { select: { topic: { select: { id: true, name: true } } } },
        } },
      },
    });
    const byId = new Map(visible.map(({ id, ...question }) => [id, question]));
    return wrongAnswers.map(({ questionId, ...answer }) => ({
      ...answer, current: byId.get(questionId) ?? null, feedback: learnerFeedbackForCorrectness(false),
    }));
  }, { isolationLevel: "RepeatableRead" });
}

export async function getStudentSkillDetail(userId: string, skillType: SkillType) {
  const [skillStats, topicStats, wrongQuestions, recentSubmissions, recommendedProblems] = await Promise.all([
    getStudentSkillStats(userId),
    getStudentTopicStats(userId),
    getStudentWrongQuestionStats(userId, 8, skillType),
    getRecentStudentSubmissions(userId, 8, skillType),
    prisma.problem.findMany({
      where: {
        ...visibleHistoryProblemWhere,
        skillType,
        userStatuses: { none: { userId, status: "SOLVED" } },
      },
      include: { sourceCollection: true, problemTopics: { include: { topic: true } } },
      orderBy: [{ difficulty: "asc" }, { orderIndex: "asc" }],
      take: 6,
    }),
  ]);

  return {
    skill: skillStats.find((stat) => stat.skillType === skillType) ?? {
      skillType,
      label: skillLabels[skillType],
      ...finalizeBucket(emptyBucket()),
    },
    relatedTopics: topicStats.filter((topic) => topic.attempted > 0).slice(0, 8),
    wrongQuestions,
    recentSubmissions,
    recommendedProblems: recommendedProblems.sort(
      (a, b) => difficultyOrder.indexOf(a.difficulty) - difficultyOrder.indexOf(b.difficulty),
    ),
  };
}

export { percent };
