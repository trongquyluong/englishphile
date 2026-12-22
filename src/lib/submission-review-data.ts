import { MAX_CELL_TEXT_LENGTH } from "@/lib/import/resource-limits";

const answerFields = ["part", "correction", "thesis", "mainIdea1", "mainIdea2", "vocabulary", "essay"] as const;
const maxAnswerBytes = 16 * 1024;

export type ReviewStudentAnswer = string | number | boolean | null | Partial<Record<(typeof answerFields)[number], string>>;

export type ReviewAnswerKey = {
  correctAnswer: string;
  correctOptionId?: string;
};

export function normalizeReviewAnswerKey(value: unknown): ReviewAnswerKey | undefined {
  if (!value || typeof value !== "object" || !("correctAnswer" in value)) return undefined;
  const raw = value.correctAnswer;
  if (typeof raw !== "string" || raw.length > MAX_CELL_TEXT_LENGTH) return undefined;
  const correctAnswer = raw.trim();
  if (!correctAnswer || correctAnswer === "—" || correctAnswer === "Cần chấm tay") return undefined;
  const id = "correctOptionId" in value ? value.correctOptionId : undefined;
  const correctOptionId = typeof id === "string" && id.length <= 512 ? id.trim() : "";
  return correctOptionId ? { correctAnswer, correctOptionId } : { correctAnswer };
}

/** Project a learner's own response without copying legacy keys or nested JSON. */
export function normalizeReviewStudentAnswer(value: unknown): ReviewStudentAnswer | undefined {
  let answer: ReviewStudentAnswer;
  if (value === null || typeof value === "string" || typeof value === "boolean") answer = value;
  else if (typeof value === "number" && Number.isFinite(value)) answer = value;
  else if (value && typeof value === "object" && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (!entries.every(([key, entry]) => answerFields.some((field) => field === key) && typeof entry === "string")) return undefined;
    answer = Object.fromEntries(entries);
  } else return undefined;
  return new TextEncoder().encode(JSON.stringify(answer)).length <= maxAnswerBytes ? answer : undefined;
}


export type ReviewPresentation = {
  prompt: string;
  rootWord: string | null;
  passage: string | null;
  options: { id: string; text: string }[];
};

export function normalizeReviewPresentation(value: unknown): ReviewPresentation | undefined {
  if (!value || typeof value !== "object" || !("prompt" in value) ||
      typeof value.prompt !== "string" || value.prompt.length > 16_000 ||
      !("options" in value) || !Array.isArray(value.options) || value.options.length > 50) return;
  const options = value.options.flatMap((option) =>
    option && typeof option === "object" && typeof option.id === "string" && option.id.length <= 120 &&
    typeof option.text === "string" && option.text.length <= 4_000
      ? [{ id: option.id, text: option.text }] : []);
  return {
    prompt: value.prompt,
    rootWord: "rootWord" in value && typeof value.rootWord === "string" ? value.rootWord.slice(0, 500) : null,
    passage: "passage" in value && typeof value.passage === "string" && value.passage.length <= 100_000
      ? value.passage : null,
    options,
  };
}
