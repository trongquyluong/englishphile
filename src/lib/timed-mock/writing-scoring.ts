import { z } from "zod";
import type { WritingLength } from "@/lib/writing-task";
import type { RubricCriterion } from "./paper";
import type { WritingTask } from "./scoring";

const ratios = {
  task: { off_topic: 0.30, partial: 0.52, adequate: 0.72, strong: 0.80, excellent: 0.94 },
  coherence: { weak: 0.42, mechanical_basic: 0.64, clear: 0.78, natural_varied: 0.92 },
  vocabulary: { basic_limited: 0.45, b1_simple: 0.62, b2_solid: 0.78, c1_precise: 0.93 },
  grammar: { frequent_errors: 0.44, noticeable_errors: 0.58, few_errors: 0.76, clean_varied: 0.93 },
} as const;

export const writingBands = z.strictObject({
  task: z.enum(Object.keys(ratios.task) as (keyof typeof ratios.task)[]),
  coherence: z.enum(Object.keys(ratios.coherence) as (keyof typeof ratios.coherence)[]),
  vocabulary: z.enum(Object.keys(ratios.vocabulary) as (keyof typeof ratios.vocabulary)[]),
  grammar: z.enum(Object.keys(ratios.grammar) as (keyof typeof ratios.grammar)[]),
});

export const errorCategory = z.enum(["grammar", "spelling", "word_choice", "punctuation"]);
export const errorSeverity = z.enum(["major", "minor"]);
export type VerifiedWritingError = { category: z.infer<typeof errorCategory>; severity: z.infer<typeof errorSeverity> };
type WritingBands = z.infer<typeof writingBands>;
type CriterionGroup = keyof WritingBands;

export function writingCriterionGroup({ id, label }: RubricCriterion): CriterionGroup {
  const kind = (name: string): CriterionGroup | null => {
    const key = name.toLowerCase().replace(/[_-]/g, " ");
    if (/\b(?:task|content|development|fulfillment|fulfilment|ideas|relevance|format)\b|nội dung|yêu cầu đề|phát triển ý/u.test(key)) return "task";
    if (/\b(?:coherence|cohesion|organization|organisation|structure|linking|layout)\b|mạch lạc|liên kết|bố cục/u.test(key)) return "coherence";
    if (/\b(?:vocab|vocabulary|lexical|lexis|diction|word choice)\b|từ vựng/u.test(key)) return "vocabulary";
    if (/\b(?:grammar|grammatical|accuracy|language|mechanics|spelling|punctuation)\b|ngữ pháp|chính tả|dấu câu|ngôn ngữ/u.test(key)) return "grammar";
    return null;
  };
  return kind(id) ?? kind(label) ?? "task";
}

function lengthPenalty(wordCount: number, length: WritingLength | undefined) {
  if (!length) return 0;
  const deviation = wordCount < length.min ? 1 - wordCount / length.min
    : length.kind !== "minimum" && wordCount > length.max ? wordCount / length.max - 1 : 0;
  return Math.min(0.10, Math.max(0, deviation - 0.25) * 0.20);
}

export function scoreWritingBands(task: WritingTask, bands: WritingBands, errors: VerifiedWritingError[], wordCount: number, integerPoints: boolean) {
  const weightedErrors = errors.reduce((total, error) => total + (error.severity === "major" ? 1 : 0.5), 0);
  const density = weightedErrors / Math.max(wordCount, 60) * 100;
  const grammarBase = ratios.grammar[bands.grammar];
  // At 3.5 verified errors per 100 words, even the strongest grammar band
  // falls to about 50%. Keep extra mistakes beyond 5/100 consequential.
  const grammarPenalty = weightedErrors <= 0.5 ? 0 : Math.max(0, density - 0.8) * 0.16;
  const grammarFloor = Math.max(0.20, 0.44 - Math.max(0, density - 5) * 0.035);
  const shortResponse = wordCount >= 100 && wordCount <= 220;
  const grammarCeiling = shortResponse && errors.length >= 5 ? 0.50 : shortResponse && errors.length >= 3 ? 0.65 : 1;
  const spellingCount = errors.filter(error => error.category === "spelling").length;
  const spellingPenalty = weightedErrors <= 0.5 ? 0 : Math.min(0.15, spellingCount * 0.05);
  const adjusted: Record<CriterionGroup, number> = {
    task: ratios.task[bands.task] - lengthPenalty(wordCount, task.description.length),
    coherence: ratios.coherence[bands.coherence],
    vocabulary: ratios.vocabulary[bands.vocabulary] - spellingPenalty,
    grammar: Math.min(grammarCeiling, Math.max(grammarFloor, grammarBase - grammarPenalty)),
  };

  const step = task.description.scoreStep ?? (integerPoints ? 1 : 0.1);
  return task.rubric.map(criterion => {
    const { id, label, max } = criterion;
    const group = writingCriterionGroup(criterion);
    const units = Math.round(max * adjusted[group] / step + 1e-9);
    const maxUnits = Math.floor(max * (group === "grammar" ? grammarCeiling : 1) / step + 1e-9);
    return { id, label, max, score: Number((Math.min(units, maxUnits) * step).toFixed(2)) };
  });
}
