/** Allowlisted responses for finalized submissions. Taking routes use learner-question DTOs. */

import type { SubmissionStatus } from "@prisma/client";
import type { ListeningTranscriptReviewDTO } from "@/lib/listening-transcript-review";
import { normalizeReviewAnswerKey, type ReviewAnswerKey, type ReviewPresentation, type ReviewStudentAnswer } from "@/lib/submission-review-data";

export interface SubmissionResultDTO {
  submissionId: string;
  submittedAt?: string;
  status: SubmissionStatus;
  score: number;
  total: number;
  answers: QuestionResultDTO[];
  listeningTranscripts: ListeningTranscriptReviewDTO[];
}

export interface QuestionResultDTO {
  questionId: string;
  isCorrect: boolean | null;
  feedback: string;
  /** Official, display-only answer released to the owner after finalization. */
  correctAnswer?: string;
  correctOptionId?: string;
  correctOptionIds?: string[];
  presentation?: ReviewPresentation;
  /** Authored explanation shown only after submission when available */
  explanation?: string;
  /** Present only in an owned saved-attempt review. */
  studentAnswer?: ReviewStudentAnswer;
  readingReview?: { selected: string | null; correct: string };
  listeningKey?: string;
  practiceReview?: { selected: string | null; correct: string | null };
  reviewUnavailable?: boolean;
  studentResponse?: string;
}

export const MAX_LEARNER_EXPLANATION_LENGTH = 4_000;

export function normalizeLearnerExplanation(explanation?: string | null): string | null {
  if (typeof explanation !== "string") return null;
  const cleaned = explanation
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.length > MAX_LEARNER_EXPLANATION_LENGTH
    ? cleaned.slice(0, MAX_LEARNER_EXPLANATION_LENGTH).trimEnd()
    : cleaned;
}

export const LEARNER_FEEDBACK = {
  correct: "Chính xác.",
  incorrect: "Chưa chính xác. Hãy xem lại kiến thức liên quan.",
  needsReview: "Đã ghi nhận câu trả lời. Nội dung này đang chờ xem xét.",
} as const;

export function learnerFeedbackForCorrectness(isCorrect: boolean | null): string {
  return isCorrect === true
    ? LEARNER_FEEDBACK.correct
    : isCorrect === false
      ? LEARNER_FEEDBACK.incorrect
      : LEARNER_FEEDBACK.needsReview;
}

/**
 * DTO for random practice responses.
 */
export interface RandomPracticeResultDTO {
  status: SubmissionStatus;
  score: number;
  total: number;
  answers: QuestionResultDTO[];
}

type SubmissionResultSource = {
  submissionId: string;
  submittedAt?: string;
  status: SubmissionStatus;
  score: number;
  total: number;
  answers: Array<Omit<QuestionResultDTO, "feedback" | "explanation"> & { explanation?: string | null; reviewKey?: ReviewAnswerKey }>;
  listeningTranscripts?: ListeningTranscriptReviewDTO[];
};

type RandomPracticeResultSource = Omit<SubmissionResultSource, "submissionId">;

export function toQuestionResult(
  questionId: string,
  isCorrect: boolean | null,
  explanation?: string | null,
  reviewKey?: ReviewAnswerKey,
): QuestionResultDTO {
  const normalizedExplanation = normalizeLearnerExplanation(explanation);
  return {
    questionId,
    isCorrect,
    feedback: learnerFeedbackForCorrectness(isCorrect),
    ...(normalizedExplanation ? { explanation: normalizedExplanation } : {}),
    ...normalizeReviewAnswerKey(reviewKey),
  };
}

export function toSubmissionResultDTO(source: SubmissionResultSource): SubmissionResultDTO {
  return {
    submissionId: source.submissionId,
    ...(source.submittedAt ? { submittedAt: source.submittedAt } : {}),
    status: source.status,
    score: source.score,
    total: source.total,
    answers: source.answers.map(({ questionId, isCorrect, explanation, reviewKey, studentAnswer, presentation, readingReview, listeningKey, practiceReview, reviewUnavailable, studentResponse }) => ({
      ...toQuestionResult(questionId, isCorrect, explanation, reviewKey),
      ...(presentation ? { presentation } : {}),
      ...(studentAnswer !== undefined ? { studentAnswer } : {}),
      ...(readingReview ? { readingReview } : {}),
      ...(listeningKey ? { listeningKey } : {}),
      ...(practiceReview ? { practiceReview } : {}),
      ...(reviewUnavailable === true ? { reviewUnavailable: true } : {}),
      ...(typeof studentResponse === "string" ? { studentResponse } : {}),
    })),
    listeningTranscripts: source.listeningTranscripts?.map((transcript) => ({
      partLabel: transcript.partLabel,
      languageTag: transcript.languageTag,
      transcript: transcript.transcript,
    })) ?? [],
  };
}

export function toRandomPracticeResultDTO(
  source: RandomPracticeResultSource,
): RandomPracticeResultDTO {
  return {
    status: source.status,
    score: source.score,
    total: source.total,
    answers: source.answers.map(({ questionId, isCorrect, explanation, reviewKey }) =>
      toQuestionResult(questionId, isCorrect, explanation, reviewKey),
    ),
  };
}
