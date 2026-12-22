import type { ContestCardScore } from "@/lib/contest-card-score";
import { archiveScoreScales } from "./archive-registration";
import { mockEditions } from "./feature";
import { categoryLabels, mockPaperSettings } from "./paper";
import type { MockResult } from "./scoring";

type ScoreFields = Pick<MockResult, "total" | "max" | "pending" | "sections">;

export function visibleMockScore<T extends ScoreFields>(score: T, hideListening: boolean): T {
  return hideListening
    ? { ...score, total: null, sections: score.sections.filter(section => section.category !== "LISTENING") }
    : score;
}

export function summarizeMockScore(snapshot: {
  edition: string | null;
  archiveScale?: string | null;
  excludedListening: boolean | null;
  result: ScoreFields | null;
}, listeningEnabled: boolean): ContestCardScore | null {
  const { edition, result } = snapshot;
  if (!result || !Array.isArray(result.sections)) return null;
  if (edition !== null && !Object.hasOwn(mockEditions, edition)) return null;
  const legacy = mockPaperSettings({ edition: (edition ?? undefined) as keyof typeof mockEditions | undefined });
  const archivedScale = archiveScoreScales.find(scale => String(scale) === snapshot.archiveScale);
  if (snapshot.archiveScale != null && !archivedScale) return null;
  const scoreScale = archivedScale ?? legacy.scoreScale;
  const hiddenListening = !listeningEnabled && snapshot.excludedListening !== true;
  const score = visibleMockScore(result, hiddenListening);
  const sections = score.sections
    .filter(section => Object.hasOwn(categoryLabels, section.category) && section.max > 0 && Number.isFinite(section.points))
    .map(({ category, points, max }) => ({
      label: categoryLabels[category],
      points: category === "WRITING" && score.pending ? null : points,
      max,
      note: category === "WRITING" && score.pending ? "Chờ chấm" : undefined,
    }));
  const provisional = hiddenListening || !Number.isFinite(score.total) || !Number.isFinite(score.max) || Boolean(score.pending);
  return {
    total: provisional ? null : score.total,
    max: provisional ? null : score.max,
    scale: scoreScale,
    note: hiddenListening && !sections.length ? "Điểm tạm ẩn" : provisional ? "Điểm sơ bộ" : undefined,
    sections,
  };
}
