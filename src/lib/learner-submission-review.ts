import "server-only";

import type { Prisma, SubmissionStatus } from "@prisma/client";
import { readPracticeReviewSnapshot, savedPracticeAnswer } from "@/lib/problems/review-snapshot";
import { prisma } from "@/lib/prisma";
import { toSubmissionResultDTO } from "@/lib/dto/submission";
import {
  isListeningLearnerEnabled,
  ListeningLearnerUnavailableError,
  requireLearnerProblemsAvailable,
} from "@/lib/listening-learner-access";
import { practiceSnapshotTranscripts } from "@/lib/listening-transcript-review";

const MAX_ID_LENGTH = 256;

function validId(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= MAX_ID_LENGTH;
}

export const practiceSubmissionAnswers = {
  orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  select: { questionId: true, isCorrect: true, studentAnswer: true, reviewSnapshot: true },
} satisfies Prisma.SubmissionAnswerFindManyArgs;

type SavedPracticeResult = {
  id: string;
  createdAt?: Date;
  problemId: string;
  status: SubmissionStatus;
  score: number | null;
  total: number | null;
  submissionAnswers: Prisma.SubmissionAnswerGetPayload<typeof practiceSubmissionAnswers>[];
};

export async function loadSavedPracticeResult(saved: SavedPracticeResult, practiceReview = false) {
  if (!isListeningLearnerEnabled()) {
    if (saved.submissionAnswers.some(({ reviewSnapshot }) => readPracticeReviewSnapshot(reviewSnapshot)?.listening)) return null;
    try {
      await requireLearnerProblemsAvailable(prisma, [saved.problemId]);
    } catch (error) {
      if (error instanceof ListeningLearnerUnavailableError) return null;
      throw error;
    }
  }

  return projectSavedPracticeResult(saved, practiceReview);
}

export function projectSavedPracticeResult(saved: SavedPracticeResult, practiceReview = false) {
  if (saved.score === null || saved.total === null) return null;
  const answers = [...saved.submissionAnswers].sort((a, b) =>
    (readPracticeReviewSnapshot(a.reviewSnapshot)?.orderIndex ?? 0) -
    (readPracticeReviewSnapshot(b.reviewSnapshot)?.orderIndex ?? 0));
  let listeningTranscripts: ReturnType<typeof practiceSnapshotTranscripts> = [];
  try {
    listeningTranscripts = practiceSnapshotTranscripts(saved.status, answers);
  } catch {
    console.error("LISTENING_TRANSCRIPT_REVIEW_FAILED");
  }
  return toSubmissionResultDTO({
    submissionId: saved.id,
    submittedAt: saved.createdAt?.toISOString(),
    status: saved.status,
    score: saved.score,
    total: saved.total,
    answers: answers.map((answer) => savedPracticeAnswer(answer, practiceReview)),
    listeningTranscripts,
  });
}

export async function getLearnerSubmissionResult(input: {
  submissionId: string;
  userId: string;
  problemId?: string;
  practiceReview?: boolean;
}) {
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
      createdAt: true,
      status: true,
      score: true,
      total: true,
      submissionAnswers: practiceSubmissionAnswers,
    },
  });
  return saved ? loadSavedPracticeResult(saved, input.practiceReview) : null;
}
