import { isFinalizedContestAttemptForResult, toLearnerContestResult } from "@/lib/dto/contest-attempt";

export type ContestCardScore = {
  total: number | null;
  max: number | null;
  scale: number;
  note?: string;
  sections: Array<{ label: string; points: number | null; max: number; note?: string }>;
};

export function hasLegacyContestTotal(attempt: { score: number | null; total: number | null; answersJson: unknown }) {
  return attempt.answersJson === null && attempt.score !== null && attempt.total !== null &&
    Number.isFinite(attempt.score) && Number.isFinite(attempt.total) &&
    attempt.score >= 0 && attempt.score <= attempt.total;
}

export function summarizeContestScore(attempt: {
  score: number | null;
  total: number | null;
  answersJson: unknown;
  status: string | null;
  submittedAt: Date | null;
}): ContestCardScore | null {
  if (!isFinalizedContestAttemptForResult(attempt)) return null;
  const result = toLearnerContestResult(attempt.answersJson);
  if (!result && !hasLegacyContestTotal(attempt)) return null;
  const sections = result?.sectionBreakdown.map(({ section, score, total, needsReview }) => ({
    label: section,
    points: needsReview && total === 0 ? null : score,
    max: total,
    note: needsReview ? `${needsReview} câu chưa tính điểm` : undefined,
  })) ?? [];
  const provisional = attempt.status === "NEEDS_REVIEW" || sections.some(section => section.note);
  return { total: attempt.score, max: attempt.total, scale: 1, sections, note: provisional ? "Điểm sơ bộ" : undefined };
}
