import "server-only";

import { practiceAnswerForReview, practiceReviewQuestionSelect } from "@/lib/problems/practice-review";
import { listeningKeyForReview } from "@/lib/problems/listening-review";
import { readingChoiceForReview } from "@/lib/problems/reading-review";
import { prisma } from "@/lib/prisma";
import { toSubmissionResultDTO, type SubmissionResultDTO } from "@/lib/dto/submission";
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
 * explanations for published content or a version the owner already attempted before archival, and any
 * post-submission Listening transcripts. Strictly scoped to userId with no
 * cross-user bypass.
 */
export async function getLearnerSubmissionResult(input: {
  submissionId: string;
  userId: string;
  problemId?: string;
  archivedOnly?: boolean;
  practiceReview?: boolean;
}): Promise<SubmissionResultDTO | null> {
  if (!validId(input.submissionId) || !validId(input.userId)) return null;
  if (input.problemId !== undefined && !validId(input.problemId)) return null;

  const saved = await prisma.submission.findFirst({
    where: {
      id: input.submissionId,
      userId: input.userId,
      ...(input.problemId ? { problemId: input.problemId } : {}),
      ...(input.archivedOnly ? { mode: { in: ["SINGLE_PROBLEM", "RANDOM_PRACTICE"] }, problem: { contentStatus: "ARCHIVED" } } : {}),
    },
    select: {
      id: true,
      problemId: true,
      status: true,
      score: true,
      total: true,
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
            select: practiceReviewQuestionSelect,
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

  if (!isListeningLearnerEnabled()) {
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
      ...(saved.problem?.contentStatus === "ARCHIVED" ? { archivedPractice: true } : {}),
    });
  } catch {
    console.error("LISTENING_TRANSCRIPT_REVIEW_FAILED");
  }

  const problemPublished = saved.problem?.contentStatus === "PUBLISHED";
  const problemArchived = saved.problem?.contentStatus === "ARCHIVED";
  return toSubmissionResultDTO({
    submissionId: saved.id,
    status: saved.status,
    score: saved.score,
    total: saved.total,
    answers: saved.submissionAnswers.map((answer) => {
      const question = answer.question;
      const visible = question?.contentStatus === "PUBLISHED" && (problemPublished || problemArchived) ||
        question?.contentStatus === "ARCHIVED" && problemArchived;
      return {
        questionId: answer.questionId,
        isCorrect: answer.isCorrect,
        explanation: visible ? question?.explanation : null,
        listeningKey: visible ? listeningKeyForReview(question) : undefined,
        readingReview: visible ? readingChoiceForReview(question, answer.studentAnswer) : undefined,
        practiceReview: input.practiceReview && visible ? practiceAnswerForReview(question, answer.studentAnswer) : undefined,
      };
    }),
    listeningTranscripts,
  });
}
