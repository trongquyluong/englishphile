import type { Question } from "@prisma/client";
import { summarizeCorrectAnswer } from "@/lib/answer-checking";
import { normalizeLearnerExplanation } from "@/lib/dto/submission";
import { normalizeLearnerQuestionOptions } from "@/lib/dto/learner-question";
import { transformationFrame, transformationGap } from "@/lib/questions/transformation-presentation";
import { isSentenceRewrite } from "@/lib/gym/catalog";

export const practiceReviewQuestionSelect = {
  contentStatus: true, explanation: true, type: true, answer: true, options: true,
  prompt: true, targetSentence: true, skillType: true, metadata: true,
} as const;

export function practiceAnswerForReview(question: Pick<Question, "type" | "answer" | "options" | "prompt" | "targetSentence" | "skillType" | "metadata">, studentAnswer: unknown) {
  const format = (value: unknown) => typeof value === "string" ? normalizeLearnerExplanation(value) : null;
  const options = normalizeLearnerQuestionOptions(question.type, question.options);
  const displayOption = (value: unknown) => {
    const text = format(value);
    const option = text && options.find(({ id }) => id.toUpperCase() === text.toUpperCase());
    return option ? option.id + ". " + option.text : text;
  };
  if (question.type.startsWith("LISTENING_")) return { selected: displayOption(studentAnswer), correct: null };
  const rawKey = summarizeCorrectAnswer(question);
  const key = rawKey === "—" || rawKey === "Cần chấm tay" || question.type === "WRITING_PROMPT" ? null : rawKey;
  if (question.type === "ERROR_IDENTIFICATION") {
    const entry = studentAnswer as { part?: string; correction?: string } | null;
    return {
      selected: format([entry?.part, entry?.correction].filter(value => typeof value === "string" && value.trim()).join(" → ")),
      correct: format(key),
    };
  }
  const metadata = question.metadata as { transformationAnswerMode?: string } | null;
  if (question.skillType && isSentenceRewrite(question, question.skillType) && metadata?.transformationAnswerMode === "GAP") {
    const { blank } = transformationFrame(question.prompt, question.targetSentence);
    if (blank) {
      const full = (text: string) => blank.prefix + transformationGap(text, blank) + blank.suffix;
      return { selected: typeof studentAnswer === "string" && studentAnswer.trim() ? format(full(studentAnswer)) : null,
        correct: key ? format(key.split(" / ").map(full).join(" / ")) : null };
    }
  }
  return { selected: displayOption(studentAnswer), correct: displayOption(key) };
}
