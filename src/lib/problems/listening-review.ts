import {
  hasListeningTruthOptions,
  isListeningMatching,
  validateListeningMCQAnswerContract,
  validateListeningShortAnswerAnswerContract,
} from "@/lib/questions/listening-contract";

export function listeningKeyForReview(
  question: { type?: string; answer?: unknown; options?: unknown; metadata?: unknown } | null | undefined,
): string | undefined {
  if (question?.type === "LISTENING_SHORT_ANSWER") {
    return validateListeningShortAnswerAnswerContract(question.answer).acceptedAnswers[0];
  }
  if (question?.type !== "LISTENING_MCQ") return;
  const contract = validateListeningMCQAnswerContract(question.options, question.answer, isListeningMatching(question.metadata));
  if (!contract.correctOptionId) return;
  if (hasListeningTruthOptions(contract.options)) {
    return contract.options.find(({ id }) => id === contract.correctOptionId)?.text;
  }
  return contract.correctOptionId;
}
