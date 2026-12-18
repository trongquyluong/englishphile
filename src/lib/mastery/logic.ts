export const masteryTiers = ["unstarted", "learning", "practicing", "mastered"] as const;
export type MasteryTier = (typeof masteryTiers)[number];

export type MasteryProgress = {
  attempted: number;
  accuracy: number | null;
  tier: MasteryTier;
  progressPercent: number;
  nextGoalText: string;
};

export function getMasteryProgress(attempted: number, accuracy: number | null): MasteryProgress {
  const validAccuracy = attempted > 0 && accuracy !== null && Number.isFinite(accuracy)
    ? Math.min(1, Math.max(0, accuracy)) : null;
  const rate = validAccuracy ?? 0;
  const tier = attempted === 0 ? "unstarted"
    : attempted < 5 || rate < 0.6 ? "learning"
    : attempted < 15 || rate < 0.8 ? "practicing"
    : "mastered";
  const nextGoalText = {
    unstarted: "Làm câu đầu tiên",
    learning: "Đạt 5 câu và đúng ít nhất 60%",
    practicing: "Đạt 15 câu và đúng ít nhất 80%",
    mastered: "Duy trì độ chính xác từ 80%",
  }[tier];

  // Both volume and accuracy must reach the mastery threshold.
  const progressPercent = Math.floor(100 * Math.max(0, Math.min(1, attempted / 15, rate / 0.8)));
  return { attempted, accuracy: validAccuracy, tier, progressPercent, nextGoalText };
}

export function selectFocusSkills<T extends MasteryProgress>(skills: readonly T[]): T[] {
  return skills
    .filter((skill) => skill.attempted > 0 && skill.tier !== "mastered")
    .sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0) || b.attempted - a.attempted)
    .slice(0, 3);
}

export type ContestRecordAttempt = {
  id: string;
  score: number | null;
  total: number | null;
  hasLegacyContestTotal?: boolean;
};

export type ContestPersonalBest = {
  eligible: boolean;
  isNewRecord: boolean;
  isTiedBest: boolean;
  bestRatio: number | null;
  previousBestRatio: number | null;
  deltaPercentagePoints: number | null;
};

export function contestAttemptRatio({ score, total, hasLegacyContestTotal }: ContestRecordAttempt) {
  if (hasLegacyContestTotal || score === null || total === null || !Number.isFinite(score) ||
      !Number.isFinite(total) || total <= 0 || score < 0 || score > total) return null;
  return score / total;
}

/** Attempts are ordered by submission time, oldest first. Later attempts never affect a past result. */
export function evaluateContestPersonalBest(
  attempts: readonly ContestRecordAttempt[],
  currentAttemptId: string,
): ContestPersonalBest {
  const currentIndex = attempts.findIndex(({ id }) => id === currentAttemptId);
  const ratio = currentIndex < 0 ? null : contestAttemptRatio(attempts[currentIndex]);
  let previousBestRatio: number | null = null;
  for (let i = 0; i < currentIndex; i++) {
    const previous = contestAttemptRatio(attempts[i]);
    if (previous !== null) previousBestRatio = Math.max(previousBestRatio ?? 0, previous);
  }
  const delta = ratio === null || previousBestRatio === null ? null : ratio - previousBestRatio;
  const tolerance = 1e-4 + Number.EPSILON;
  const isTiedBest = delta !== null && Math.abs(delta) <= tolerance;

  return {
    eligible: delta !== null,
    isNewRecord: delta !== null && delta > tolerance,
    isTiedBest,
    bestRatio: ratio === null ? previousBestRatio : Math.max(ratio, previousBestRatio ?? 0),
    previousBestRatio,
    deltaPercentagePoints: delta === null ? null : isTiedBest ? 0 : delta * 100,
  };
}
