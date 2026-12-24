import { isReviewProgress, isVocabularyItemId, masteredVocabularyStage, sanitizeProgress, type Progress, type ReviewProgress } from "./model";

export const vocabularySyncBatchSize = 500;
export const vocabularyReviewUrl = "/vocabulary?review=due";
export const vocabularyOwnerHeader = "X-Vocabulary-Owner";

export type VocabularyProgressEntry = ReviewProgress & { itemId: string };
export type VocabularySummary = { dueCount: number; totalTracked: number; masteredCount: number };

export function reviewIsNewer(local: ReviewProgress, remote: ReviewProgress | undefined) {
  return !remote || local.attempts > remote.attempts ||
    (local.attempts === remote.attempts && local.dueAt > remote.dueAt);
}

export function diffProgressToSync(local: unknown, remote: unknown): VocabularyProgressEntry[] {
  const valid = sanitizeProgress(remote);
  return Object.entries(sanitizeProgress(local)).flatMap(([itemId, row]) =>
    row.attempts > 0 && reviewIsNewer(row, valid[itemId]) ? [{ itemId, ...row }] : [],
  );
}

export function mergeProgress(local: unknown, remote: unknown): Progress {
  const merged = sanitizeProgress(remote);
  for (const [id, row] of Object.entries(sanitizeProgress(local))) {
    if (reviewIsNewer(row, merged[id])) merged[id] = row;
  }
  return merged;
}

export function summarizeVocabularyProgress(progress: Progress, now: number): VocabularySummary {
  const entries = Object.values(progress);
  return {
    totalTracked: entries.length,
    dueCount: entries.filter(({ dueAt }) => dueAt <= now).length,
    masteredCount: entries.filter(({ stage }) => stage >= masteredVocabularyStage).length,
  };
}

export function parseVocabularySyncPayload(payload: unknown): VocabularyProgressEntry[] | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) ||
    Object.keys(payload).length !== 1 || !("entries" in payload)) return null;
  return parseVocabularySyncEntries(payload.entries);
}

export function parseVocabularySyncEntries(entries: unknown): VocabularyProgressEntry[] | null {
  if (!Array.isArray(entries) || entries.length > vocabularySyncBatchSize) return null;
  const ids = new Set<string>();
  const parsed: VocabularyProgressEntry[] = [];
  for (const row of entries) {
    if (!isReviewProgress(row) || row.attempts === 0 || !("itemId" in row) || !isVocabularyItemId(row.itemId) ||
      Object.keys(row).length !== 4 || ids.has(row.itemId)) return null;
    const { itemId, stage, dueAt, attempts } = row;
    ids.add(itemId);
    parsed.push({ itemId, stage, dueAt, attempts });
  }
  return parsed;
}
