import type { QuestionResultDTO } from "@/lib/dto/submission";

export function readingChoiceForReview(
  question: { type?: string; answer?: unknown } | null | undefined,
  studentAnswer: unknown,
): QuestionResultDTO["readingReview"] {
  if (question?.type !== "READING_MCQ" || !question.answer || typeof question.answer !== "object") return;
  const { correctOptionId, correctOption } = question.answer as Record<string, unknown>;
  const option = (value: unknown) =>
    typeof value === "string" && /^[A-D]$/i.test(value.trim()) ? value.trim().toUpperCase() : null;
  const correct = option(correctOptionId ?? correctOption);
  if (correct) return { correct, selected: option(studentAnswer) };
}
