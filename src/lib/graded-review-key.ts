import type { Question, QuestionType } from "@prisma/client";
import { checkQuestionAnswer } from "@/lib/answer-checking";
import { hasListeningContent } from "@/lib/listening-learner-access";
import { canonicalizeErrorIdentificationPart, isErrorIdentificationPartId } from "@/lib/questions/error-identification-contract";
import { normalizeReviewAnswerKey, type ReviewAnswerKey } from "@/lib/submission-review-data";

type GradableQuestion = {
  type: QuestionType;
  answer: Parameters<typeof checkQuestionAnswer>[0]["answer"];
  explanation: string | null;
  options?: unknown;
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
    case "LISTENING_MCQ":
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

export function practiceReviewSnapshot(
  results: { question: GradableQuestion & Pick<Question, "id" | "skillType" | "metadata">; reviewKey?: ReviewAnswerKey }[],
  fingerprint?: string,
) {
  const containsListening = results.some(({ question }) =>
    hasListeningContent({ skillType: question.skillType, questionType: question.type }, [question]));
  return {
    version: 2 as const,
    containsListening,
    ...(fingerprint ? { fingerprint } : {}),
    // Persist just the releaseable key. Learner answers already live in SubmissionAnswer.
    reviewKeys: results.flatMap(({ question, reviewKey }) => reviewKey
      ? [{ questionId: question.id, ...reviewKey }] : []),
  };
}

type PracticeReviewSnapshot = { keys: ReadonlyMap<string, ReviewAnswerKey>; containsListening: boolean };

export function readPracticeReviewSnapshot(value: unknown): PracticeReviewSnapshot | undefined {
  if (!value || typeof value !== "object" || !("version" in value) || value.version !== 2) return undefined;
  const keys = new Map<string, ReviewAnswerKey>();
  if ("reviewKeys" in value && Array.isArray(value.reviewKeys)) {
    for (const item of value.reviewKeys) {
      if (!item || typeof item !== "object" || typeof item.questionId !== "string") continue;
      const reviewKey = normalizeReviewAnswerKey(item);
      if (reviewKey) keys.set(item.questionId, reviewKey);
    }
  }
  return { keys, containsListening: !("containsListening" in value && value.containsListening === false) };
}

export function savedPracticeReviewKey(
  snapshot: PracticeReviewSnapshot | undefined,
  answer: { questionId: string; question?: (GradableQuestion & { contentStatus: string; updatedAt: Date }) | null },
  submittedAt: Date | undefined,
  problemPublished: boolean,
) {
  if (snapshot) return snapshot.keys.get(answer.questionId);
  const question = answer.question;
  if (problemPublished && submittedAt && question?.contentStatus === "PUBLISHED" && question.updatedAt <= submittedAt) {
    return gradedReviewKey(question);
  }
}
