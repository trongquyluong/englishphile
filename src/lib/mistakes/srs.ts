const day = 24 * 60 * 60 * 1000;

export function drillProgress(correct: boolean, existingStreak: number, now: Date) {
  if (!correct) return { status: "ACTIVE", correctStreak: 0, nextReviewAt: new Date(now.getTime() + day) };
  if (existingStreak >= 1) return { status: "MASTERED", correctStreak: 2, nextReviewAt: now };
  return { status: "ACTIVE", correctStreak: 1, nextReviewAt: new Date(now.getTime() + 3 * day) };
}
