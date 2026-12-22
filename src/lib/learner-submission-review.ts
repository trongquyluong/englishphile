import "server-only";

import { prisma } from "@/lib/prisma";
import { toSubmissionResultDTO, type SubmissionResultDTO } from "@/lib/dto/submission";
import { normalizeReviewStudentAnswer } from "@/lib/submission-review-data";
import { readPracticeReviewSnapshot, savedPracticeReviewKey } from "@/lib/graded-review-key";
import {
  isListeningLearnerEnabled,
  ListeningLearnerUnavailableError,
  requireLearnerProblemsAvailable,
} from "@/lib/listening-learner-access";
import {
  getPracticeListeningTranscriptReviews,
  type ListeningTranscriptReviewDTO,
} from "@/lib/listening-transcript-review";

const MAX_ID_LENGTH = 256;

function validId(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_ID_LENGTH;
}

/**
 * Loads a learner's own saved practice submission result with authored
 * explanations (only for currently PUBLISHED problem/questions) and any
 * post-submission Listening transcripts. Strictly scoped to userId with no
 * cross-user bypass.
 */
export async function getLearnerSubmissionResult(input: {
  submissionId: string;
  userId: string;
  problemId?: string;
}): Promise<SubmissionResultDTO | null> {
  if (!validId(input.submissionId) || !validId(input.userId)) return null;
  if (input.problemId !== undefined && !validId(input.problemId)) return null;

  const saved = await prisma.submission.findFirst({
    where: {
      id: input.submissionId,
      userId: input.userId,
      ...(input.problemId ? { problemId: input.problemId } : {}),
    },
    select: {
      id: true,
      problemId: true,
      status: true,
      score: true,
      total: true,
      answers: true,
      createdAt: true,
      problem: {
        select: { contentStatus: true },
      },
      submissionAnswers: {
        orderBy: [{ question: { orderIndex: "asc" } }, { createdAt: "asc" }, { id: "asc" }],
        select: {
          questionId: true,
          isCorrect: true,
          studentAnswer: true,
          question: {
            select: { contentStatus: true, explanation: true, updatedAt: true, type: true, options: true, answer: true },
          },
        },
      },
    },
  });

  if (
    !saved ||
    saved.score === null ||
    saved.total === null ||
    saved.submissionAnswers.length === 0
  ) {
    return null;
  }

  const snapshot = readPracticeReviewSnapshot(saved.answers);
  if (!isListeningLearnerEnabled()) {
    if (snapshot?.containsListening) return null;
    try {
      await requireLearnerProblemsAvailable(prisma, [saved.problemId]);
    } catch (error) {
      if (error instanceof ListeningLearnerUnavailableError) return null;
      throw error;
    }
  }

  let listeningTranscripts: ListeningTranscriptReviewDTO[] = [];
  try {
    listeningTranscripts = await getPracticeListeningTranscriptReviews({
      submissionId: saved.id,
      userId: input.userId,
    });
  } catch {
    console.error("LISTENING_TRANSCRIPT_REVIEW_FAILED");
  }

  const problemPublished = saved.problem?.contentStatus === "PUBLISHED";
  const result = toSubmissionResultDTO({
    submissionId: saved.id,
    status: saved.status,
    score: saved.score,
    total: saved.total,
    answers: saved.submissionAnswers.map((answer) => ({
      questionId: answer.questionId,
      isCorrect: answer.isCorrect,
      reviewKey: savedPracticeReviewKey(snapshot, answer, saved.createdAt, problemPublished),
      explanation:
        problemPublished && answer.question?.contentStatus === "PUBLISHED"
          ? answer.question.explanation
          : null,
    })),
    listeningTranscripts,
  });
  if (saved.createdAt) result.submittedAt = saved.createdAt.toISOString();
  const ownedAnswers = new Map(saved.submissionAnswers.map((answer) => [answer.questionId, normalizeReviewStudentAnswer(answer.studentAnswer)]));
  return {
    ...result,
    answers: result.answers.map((answer) => {
      const studentAnswer = ownedAnswers.get(answer.questionId);
      return studentAnswer === undefined ? answer : { ...answer, studentAnswer };
    }),
  };
}
