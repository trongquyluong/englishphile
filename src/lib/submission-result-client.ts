import type { SubmissionResultPayload } from "@/lib/problem-types";
import { normalizeReviewAnswerKey, normalizeReviewPresentation, normalizeReviewStudentAnswer } from "@/lib/submission-review-data";

const MAX_EXPLANATION_LENGTH = 4_000;

function parseResultPayload(value: unknown, questionIds?: string[]): SubmissionResultPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid submission result");
  const result = value as Record<string, unknown>;
  if (
    typeof result.status !== "string" || !["ACCEPTED", "WRONG_ANSWER", "PARTIAL", "NEEDS_REVIEW"].includes(result.status) ||
    typeof result.score !== "number" || !Number.isInteger(result.score) ||
    typeof result.total !== "number" || !Number.isInteger(result.total) ||
    result.score < 0 || result.total < 0 || result.score > result.total ||
    (result.submissionId !== undefined && (typeof result.submissionId !== "string" || !result.submissionId.trim())) ||
    !Array.isArray(result.answers)
  ) throw new Error("Invalid submission result");

  if (questionIds) {
    if (result.answers.length !== questionIds.length) throw new Error("Invalid submission result");
    const expected = new Set(questionIds);
    if (expected.size !== questionIds.length || result.total > questionIds.length) throw new Error("Invalid submission result");
    for (const answer of result.answers) {
      if (!answer || typeof answer !== "object" || Array.isArray(answer) ||
        typeof answer.questionId !== "string" || !expected.delete(answer.questionId)) {
        throw new Error("Invalid submission result");
      }
    }
    if (expected.size) throw new Error("Invalid submission result");
  } else {
    if (!result.submissionId || result.answers.length === 0 || result.total > result.answers.length) {
      throw new Error("Invalid submission result");
    }
    const seen = new Set<string>();
    for (const answer of result.answers) {
      if (!answer || typeof answer !== "object" || Array.isArray(answer) ||
        typeof answer.questionId !== "string" || !answer.questionId.trim() || seen.has(answer.questionId)) {
        throw new Error("Invalid submission result");
      }
      seen.add(answer.questionId);
    }
  }

  const normalizedAnswers: SubmissionResultPayload["answers"] = [];
  for (const answer of result.answers) {
    if (!answer || typeof answer !== "object" || Array.isArray(answer) ||
      typeof answer.questionId !== "string" ||
      (answer.isCorrect !== null && typeof answer.isCorrect !== "boolean") ||
      typeof answer.feedback !== "string") {
      throw new Error("Invalid submission result");
    }
    let explanation: string | undefined;
    if (answer.explanation !== undefined && answer.explanation !== null) {
      if (typeof answer.explanation !== "string" || !answer.explanation.trim() || answer.explanation.length > MAX_EXPLANATION_LENGTH) {
        throw new Error("Invalid submission result");
      }
      explanation = answer.explanation;
    }
    const studentAnswer = questionIds ? undefined : normalizeReviewStudentAnswer(answer.studentAnswer);
    const review = answer.readingReview;
    if (review !== undefined && (!review || typeof review !== "object" ||
      typeof review.correct !== "string" || !/^[A-D]$/.test(review.correct) ||
      (review.selected !== null && (typeof review.selected !== "string" || !/^[A-D]$/.test(review.selected))))) {
      throw new Error("Invalid Reading review");
    }
    const listeningKey = answer.listeningKey;
    if (listeningKey !== undefined && (typeof listeningKey !== "string" || !listeningKey.trim() || listeningKey.length > 120)) {
      throw new Error("Invalid Listening review");
    }
    const practiceReview = answer.practiceReview;
    const isReviewText = (value: unknown) => value === null || typeof value === "string" && value.length <= MAX_EXPLANATION_LENGTH;
    if (practiceReview !== undefined && (!practiceReview || typeof practiceReview !== "object" ||
      !isReviewText(practiceReview.selected) || !isReviewText(practiceReview.correct))) throw new Error("Invalid practice review");
    const presentation = normalizeReviewPresentation(answer.presentation);
    normalizedAnswers.push({
      questionId: answer.questionId,
      isCorrect: answer.isCorrect,
      feedback: answer.feedback,
      ...(explanation ? { explanation } : {}),
      ...(studentAnswer !== undefined ? { studentAnswer } : {}),
      ...normalizeReviewAnswerKey(answer),
      ...(presentation ? { presentation } : {}),
      ...(listeningKey ? { listeningKey } : {}),
      ...(practiceReview ? { practiceReview: { selected: practiceReview.selected, correct: practiceReview.correct } } : {}),
      ...(answer.reviewUnavailable === true ? { reviewUnavailable: true } : {}),
      ...(typeof answer.studentResponse === "string" ? { studentResponse: answer.studentResponse } : {}),
      ...(review ? { readingReview: { selected: review.selected, correct: review.correct } } : {}),
    });
  }

  const correct = normalizedAnswers.filter((answer) => answer.isCorrect === true).length;
  const marked = normalizedAnswers.filter((answer) => answer.isCorrect !== null).length;
  const expectedStatus = normalizedAnswers.length === 0 || marked !== normalizedAnswers.length ? "NEEDS_REVIEW" :
    correct === normalizedAnswers.length ? "ACCEPTED" : correct === 0 ? "WRONG_ANSWER" : "PARTIAL";
  if (result.score !== correct || result.total !== marked || result.status !== expectedStatus) throw new Error("Invalid submission result");
  const transcripts = result.listeningTranscripts ?? [];
  if (!Array.isArray(transcripts) || transcripts.some((item) => !item || typeof item !== "object" || Array.isArray(item) ||
    (item.partLabel !== null && typeof item.partLabel !== "string") ||
    typeof item.languageTag !== "string" || typeof item.transcript !== "string")) throw new Error("Invalid submission result");
  return {
    ...(typeof result.submissionId === "string" ? { submissionId: result.submissionId } : {}),
    ...(!questionIds && typeof result.submittedAt === "string" && Number.isFinite(Date.parse(result.submittedAt))
      ? { submittedAt: result.submittedAt } : {}),
    status: result.status,
    score: result.score,
    total: result.total,
    answers: normalizedAnswers,
    listeningTranscripts: transcripts.map((item) => ({
      partLabel: item.partLabel,
      languageTag: item.languageTag,
      transcript: item.transcript,
    })),
  };
}

/** Reject malformed responses rather than rendering an apparent successful submission. */
export function parseSubmissionResult(value: unknown, questionIds: string[]): SubmissionResultPayload {
  return parseResultPayload(value, questionIds);
}

/** Reject malformed responses when reopening an owned saved submission. */
export function parseSavedSubmissionResult(value: unknown): SubmissionResultPayload {
  return parseResultPayload(value);
}
