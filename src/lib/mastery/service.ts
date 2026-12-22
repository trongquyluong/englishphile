import { Prisma, type ContestAttemptStatus, type SkillType } from "@prisma/client";
import { getStudentSkillStats, visibleHistoryProblemWhere } from "@/lib/analytics/student";
import { isFinalizedContestAttemptForResult } from "@/lib/dto/contest-attempt";
import { skillLabels, skillOrder } from "@/lib/labels";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { prisma } from "@/lib/prisma";
import { countMasteredVocabularyItems } from "@/lib/vocabulary/progress-service";
import { gymMockAttemptPrefix } from "@/lib/timed-mock/attempt-scope";
import type { MockResult } from "@/lib/timed-mock/scoring";
import type { MockState } from "@/lib/timed-mock/service";
import {
  contestAttemptRatio, evaluateContestPersonalBest, getMasteryProgress, selectFocusSkills,
  type ContestPersonalBest, type ContestRecordAttempt, type MasteryProgress, type MasteryTier,
} from "./logic";

export type SkillMastery = MasteryProgress & { skillType: SkillType; label: string };
export type TopicMastery = MasteryProgress & { id: string; name: string; slug: string };
export type PersonalBests = {
  bestContestRatio: number | null;
  longestStreak: number;
  totalActiveDays: number;
  weeklyGoalsHit: number;
  masteredVocabulary: number;
};
export type MasterySummary = {
  skills: SkillMastery[];
  focusSkills: SkillMastery[];
  topics: TopicMastery[];
  personalBests: PersonalBests;
  masteryCounts: Record<MasteryTier, number>;
};

type ContestScoreRow = ContestRecordAttempt & { status: ContestAttemptStatus; submittedAt: Date };

async function readContestScores(userId: string, contestId?: string) {
  // Check the score snapshot header in PostgreSQL. The response carries no answer payload
  // and excludes both SQL and JSON null (legacy score-only attempts).
  const rows = await prisma.$queryRaw<ContestScoreRow[]>`
    SELECT "id", "status", "submittedAt", "score", "total"
    FROM "ContestAttempt"
    WHERE "userId" = ${userId}
      ${contestId === undefined ? Prisma.empty : Prisma.sql`AND "contestId" = ${contestId}`}
      AND "status" IN ('SUBMITTED', 'LATE')
      AND "submittedAt" IS NOT NULL AND "total" > 0 AND "score" IS NOT NULL
      AND jsonb_typeof("answersJson") = 'object'
      AND ("answersJson"->'version' IS NULL OR "answersJson"->'version' = '1'::jsonb)
      AND jsonb_typeof("answersJson"->'total') = 'number'
      AND jsonb_typeof("answersJson"->'score') = 'number'
    ORDER BY "submittedAt", "id"
  `;
  return rows.filter(isFinalizedContestAttemptForResult);
}

function readTimedMockScores(userId: string, contestSlug?: string) {
  return prisma.timedMockAttempt.findMany({
    where: {
      userId,
      submittedAt: { not: null },
      result: { not: Prisma.AnyNull },
      NOT: { id: { startsWith: gymMockAttemptPrefix } },
      ...(contestSlug === undefined ? {} : { paperRecord: { contest: { slug: contestSlug } } }),
      ...(isListeningLearnerEnabled() ? {} : { paper: { path: ["excludedListening"], equals: true } }),
    },
    select: { id: true, contestId: true, submittedAt: true, result: true },
    orderBy: [{ submittedAt: "asc" }, { id: "asc" }],
  });
}

function scoredMockAttempt({ id, result }: { id: string; result: unknown }) {
  if (result === null || typeof result !== "object") return [];
  const value = result as Partial<MockResult>;
  const { total: score, max: total, paperVersion, sections, pending } = value;
  if (typeof score !== "number" || typeof total !== "number" || pending !== null ||
      typeof paperVersion !== "string" || !paperVersion || !Array.isArray(sections)) return [];
  const attempt = { id, score, total };
  if (contestAttemptRatio(attempt) === null ||
      sections.some((section) => !section || typeof section.category !== "string" || !Number.isFinite(section.max))) return [];
  // A revised paper or scoring scope starts a separate record history for that exam.
  const scope = JSON.stringify([paperVersion, total, sections.map(({ category, max }) => [category, max]).sort()]);
  return [{ ...attempt, scope }];
}

export async function getUserMasterySummary(userId: string): Promise<MasterySummary | null> {
  try {
    const includeHistory = isListeningLearnerEnabled();
    const [profiles, topicProfiles, contestScores, mockScores, streak, masteredVocabulary] = await Promise.all([
      includeHistory ? prisma.userSkillProfile.findMany({
        where: { userId }, select: { skillType: true, attempted: true, accuracy: true },
      }) : [],
      includeHistory ? prisma.userTopicProfile.findMany({
        where: { userId, topic: { problemTopics: { some: { problem: visibleHistoryProblemWhere } } } },
        select: { attempted: true, accuracy: true, topic: { select: { id: true, name: true, slug: true } } },
      }) : [],
      includeHistory ? readContestScores(userId) : [],
      includeHistory ? readTimedMockScores(userId) : [],
      prisma.userStreak.findUnique({
        where: { userId }, select: { longestStreak: true, totalActiveDays: true, weeklyGoalsHit: true },
      }),
      countMasteredVocabularyItems(userId),
    ]);

    const skillProfiles = includeHistory && !profiles.length ? await getStudentSkillStats(userId) : profiles;
    const bySkill = new Map(skillProfiles.map((profile) => [profile.skillType, profile]));
    const skills = includeHistory ? skillOrder.map((skillType) => {
      const profile = bySkill.get(skillType);
      return { skillType, label: skillLabels[skillType], ...getMasteryProgress(profile?.attempted ?? 0, profile?.accuracy ?? null) };
    }) : [];
    const masteryCounts = { unstarted: 0, learning: 0, practicing: 0, mastered: 0 };
    skills.forEach(({ tier }) => { masteryCounts[tier]++; });

    const topics = topicProfiles
      .map(({ topic, attempted, accuracy }) => ({ ...topic, ...getMasteryProgress(attempted, accuracy) }))
      .sort((a, b) => b.attempted - a.attempted || (b.accuracy ?? 0) - (a.accuracy ?? 0) || a.slug.localeCompare(b.slug));
    let bestContestRatio: number | null = null;
    for (const attempt of [...contestScores, ...mockScores.flatMap(scoredMockAttempt)]) {
      const ratio = contestAttemptRatio(attempt);
      if (ratio !== null) bestContestRatio = Math.max(bestContestRatio ?? 0, ratio);
    }
    return {
      skills, focusSkills: selectFocusSkills(skills), topics, masteryCounts,
      personalBests: { bestContestRatio, longestStreak: streak?.longestStreak ?? 0,
        totalActiveDays: streak?.totalActiveDays ?? 0, weeklyGoalsHit: streak?.weeklyGoalsHit ?? 0, masteredVocabulary },
    };
  } catch {
    return null;
  }
}

export async function getContestPersonalBestForAttempt(userId: string, contestId: string, attemptId: string): Promise<ContestPersonalBest | null> {
  if (!isListeningLearnerEnabled()) return null;
  try {
    return evaluateContestPersonalBest(await readContestScores(userId, contestId), attemptId);
  } catch {
    return null;
  }
}

export async function getTimedMockPersonalBestForAttempt(userId: string, contestSlug: string, attemptId: string): Promise<ContestPersonalBest | null> {
  try {
    const attempts = (await readTimedMockScores(userId, contestSlug)).flatMap(scoredMockAttempt);
    const current = attempts.find(({ id }) => id === attemptId);
    if (!current) return null;
    return evaluateContestPersonalBest(attempts.filter(({ scope }) => scope === current.scope), attemptId);
  } catch {
    return null;
  }
}

export function getTimedMockPersonalBestForState(
  userId: string,
  contestSlug: string,
  state: Pick<MockState, "id" | "submittedAt" | "result"> | null,
) {
  if (!state?.submittedAt || !state.result || state.result.total === null || state.result.pending) return null;
  return getTimedMockPersonalBestForAttempt(userId, contestSlug, state.id);
}
