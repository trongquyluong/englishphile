import type { PracticeFormat } from "@/lib/gym/catalog";
import { taskTypeKeys, type TaskType } from "./classify-task-type";

export const minimumAttempts = 5;
export type TimeRange = "all" | "30d";

const tasks: Record<TaskType, { label: string; format: PracticeFormat[]; reading?: true }> = {
  word_formation: { label: "Word Formation", format: ["wordForm"] },
  open_cloze: { label: "Open Cloze", format: ["openCloze"] },
  guided_cloze: { label: "Guided Cloze", format: ["guidedCloze", "wordBank"] },
  sentence_transformation: { label: "Sentence Transformation", format: ["transformation"] },
  reading_comprehension: { label: "Đọc hiểu", reading: true, format: ["comprehension", "mcq", "shortAnswer"] },
  reading_matching: { label: "Ghép thông tin và đọc đối chiếu", reading: true, format: ["matchingTfng", "matching", "headings", "tf", "tfng", "gappedText", "ordering", "sentenceArrangement"] },
  lexico_grammar_mcq: { label: "Trắc nghiệm từ vựng và ngữ pháp", format: ["mcq"] },
  lexico_grammar_other: { label: "Từ vựng và ngữ pháp khác", format: [] },
  reading_other: { label: "Dạng đọc khác", reading: true, format: [] },
};

export function gymTaskRoute(key: TaskType) {
  const { reading, format } = tasks[key];
  const query = new URLSearchParams();
  for (const value of format) query.append("format", value);
  const route = reading ? "/gym/reading" : "/gym/use-of-english";
  return query.size ? route + "?" + query : route;
}

export function parseTimeRange(value: unknown): TimeRange {
  return value === "30d" ? "30d" : "all";
}

export function attemptWindow(range: TimeRange, now: Date) {
  return range === "30d" ? { gte: new Date(now.getTime() - 30 * 24 * 60 * 60_000), lte: now } : { lte: now };
}

export function summarizeWeakness(attempts: Iterable<{ key: TaskType; correct: boolean }>, activeMistakes: Iterable<TaskType>) {
  const counts = Object.fromEntries(taskTypeKeys.map(key => [key, { attemptedCount: 0, correctCount: 0, activeMistakesCount: 0 }])) as Record<
    TaskType, { attemptedCount: number; correctCount: number; activeMistakesCount: number }
  >;
  for (const { key, correct } of attempts) {
    counts[key].attemptedCount++;
    if (correct) counts[key].correctCount++;
  }
  for (const key of activeMistakes) counts[key].activeMistakesCount++;

  const buckets = taskTypeKeys.flatMap(key => {
    const { attemptedCount, correctCount, activeMistakesCount } = counts[key];
    if (!attemptedCount && !activeMistakesCount) return [];
    return [{
      key, label: tasks[key].label, attemptedCount, correctCount, activeMistakesCount,
      accuracyPct: attemptedCount ? correctCount * 100 / attemptedCount : null,
      recommendedRoute: gymTaskRoute(key),
    }];
  }).sort((left, right) =>
    (left.accuracyPct ?? 101) - (right.accuracyPct ?? 101) ||
    right.activeMistakesCount - left.activeMistakesCount ||
    right.attemptedCount - left.attemptedCount,
  );
  const weakestBucket = buckets.find(bucket => bucket.attemptedCount >= minimumAttempts) ?? null;
  return {
    buckets, weakestBucket, hasEnoughData: weakestBucket !== null,
    totalObjectiveAttempted: buckets.reduce((total, bucket) => total + bucket.attemptedCount, 0),
    totalActiveMistakes: buckets.reduce((total, bucket) => total + bucket.activeMistakesCount, 0),
  };
}

export type WeaknessSummary = ReturnType<typeof summarizeWeakness>;
export type WeaknessBucket = WeaknessSummary["buckets"][number];
