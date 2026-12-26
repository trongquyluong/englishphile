import type { QuestionType } from "@prisma/client";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { isListeningMatching, validateListeningMCQAnswerContract } from "@/lib/questions/listening-contract";
import { canonicalizeErrorIdentificationPart, isErrorIdentificationPartId } from "@/lib/questions/error-identification-contract";
import { normalizeReviewAnswerKey, type ReviewAnswerKey } from "@/lib/submission-review-data";

type GradableQuestion = {
  type: QuestionType;
  answer: Parameters<typeof checkQuestionAnswer>[0]["answer"];
  explanation: string | null;
  options?: unknown;
  metadata?: unknown;
};

/** Build a display-only key from the question revision that was graded. */
export function gradedReviewKey(
  question: GradableQuestion,
  gradedAnswer = checkQuestionAnswer(question, "").correctAnswer,
): ReviewAnswerKey | undefined {
  const answer = question.answer;
  const fields = answer && typeof answer === "object" && !Array.isArray(answer) ? answer : null;
  switch (question.type) {
    case "MCQ":
    case "GUIDED_CLOZE":
    case "READING_MCQ": {
      const id = fields?.correctOptionId;
      const label = typeof id === "string" || typeof id === "number" ? String(id) : undefined;
      if (label && Array.isArray(question.options)) {
        const normalized = label.trim().toUpperCase();
        const hasOption = question.options.some((option) => {
          if (!option || typeof option !== "object") return false;
          const optionId = option.id ?? option.label;
          return (typeof optionId === "string" || typeof optionId === "number") &&
            String(optionId).trim().toUpperCase() === normalized;
        });
        if (!hasOption) return undefined;
      }
      return normalizeReviewAnswerKey({ correctAnswer: label, correctOptionId: label });
    }
    case "LISTENING_MCQ": {
      const { correctOptionId } = validateListeningMCQAnswerContract(question.options, question.answer, isListeningMatching(question.metadata));
      return normalizeReviewAnswerKey({ correctAnswer: gradedAnswer, correctOptionId });
    }
    case "PRONUNCIATION_ODD_ONE_OUT":
      return normalizeReviewAnswerKey({ correctAnswer: gradedAnswer, correctOptionId: gradedAnswer });
    case "ERROR_IDENTIFICATION": {
      const part = canonicalizeErrorIdentificationPart(fields?.correctPart);
      return normalizeReviewAnswerKey({ correctAnswer: gradedAnswer, correctOptionId: isErrorIdentificationPartId(part) ? part : undefined });
    }
    default:
      return normalizeReviewAnswerKey({ correctAnswer: gradedAnswer });
  }
}
