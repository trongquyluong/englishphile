import type { Difficulty, SkillType } from "@prisma/client";

export type DailyChallengeSummary = {
  challengeDate: string;
  challenge: {
    title: string;
    slug: string;
    skillType: SkillType;
    difficulty: Difficulty;
    estimatedMinutes: number | null;
  } | null;
  completedCount: number;
  completion: { score: number | null; total: number | null } | null;
  nextResetAt: string;
  serverNow: string;
};
