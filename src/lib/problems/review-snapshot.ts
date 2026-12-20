import "server-only";

import type { Prisma, Question } from "@prisma/client";
import { normalizeLearnerExplanation, type QuestionResultDTO } from "@/lib/dto/submission";
import { listeningKeyForReview } from "@/lib/problems/listening-review";
import { practiceAnswerForReview } from "@/lib/problems/practice-review";
import { readingChoiceForReview } from "@/lib/problems/reading-review";

export function createPracticeReviewSnapshot(question: Question, studentAnswer: unknown) {
  const listening = question.type === "LISTENING_MCQ" || question.type === "LISTENING_SHORT_ANSWER";
  return {
    version: 1,
    revision: question.reviewRevision,
    orderIndex: question.orderIndex,
    explanation: normalizeLearnerExplanation(question.explanation),
    practiceReview: practiceAnswerForReview(question, studentAnswer),
    readingReview: readingChoiceForReview(question, studentAnswer) ?? null,
    listeningKey: listeningKeyForReview(question) ?? null,
    listening,
    listeningMetadata: listening ? question.metadata : null,
  } satisfies Prisma.InputJsonObject;
}

type PracticeReviewSnapshot = ReturnType<typeof createPracticeReviewSnapshot>;

// Snapshots come exclusively from the server writer and are immutable in the DB.
export function readPracticeReviewSnapshot(value: unknown): PracticeReviewSnapshot | null {
  if (!value || typeof value !== "object" || !("version" in value) || value.version !== 1 ||
      !("revision" in value) || typeof value.revision !== "string") return null;
  return value as PracticeReviewSnapshot;
}

export function savedPracticeAnswer(
  answer: { questionId: string; isCorrect: boolean | null; studentAnswer: Prisma.JsonValue; reviewSnapshot: Prisma.JsonValue },
  includePracticeReview: boolean,
): Omit<QuestionResultDTO, "feedback"> {
  const { questionId, isCorrect, studentAnswer } = answer;
  const snapshot = readPracticeReviewSnapshot(answer.reviewSnapshot);
  if (!snapshot) {
    const text = typeof studentAnswer === "string" ? studentAnswer : studentAnswer === null ? "" : JSON.stringify(studentAnswer);
    return {
      questionId, isCorrect, reviewUnavailable: true,
      studentResponse: text,
    };
  }
  return {
    questionId, isCorrect,
    explanation: snapshot.explanation ?? undefined,
    readingReview: snapshot.readingReview ?? undefined,
    listeningKey: snapshot.listeningKey ?? undefined,
    practiceReview: includePracticeReview ? snapshot.practiceReview : undefined,
  };
}
