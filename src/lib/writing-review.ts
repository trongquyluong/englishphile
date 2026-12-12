import "server-only";

import { prisma } from "@/lib/prisma";
import { toLearnerWritingFeedback, toLearnerWritingGradeResult } from "@/lib/dto/writing-grade";
import {
  isWritingReviewTimestamp,
  targetWordCountValues,
  WRITING_GRADER_MAX_ESSAY_CHARS,
  type TargetWordCount,
  type WritingReviewData,
} from "@/lib/writing-grader-shared";

const targetWordCounts = new Set<string>(targetWordCountValues);

export function writingReviewHref(prompt: string, writingSubmission: string) {
  return "/gym/writing/grader?" + new URLSearchParams({ prompt, writingSubmission }) + "#writing-grade-result";
}

export async function getLatestWritingReview(
  userId: string,
  promptSlug: string,
  rubric?: string,
  submissionId?: string,
): Promise<WritingReviewData | null> {
  if (!userId || !promptSlug || (submissionId !== undefined && (!submissionId || submissionId.length > 256))) return null;

  const submission = await prisma.writingSubmission.findFirst({
    where: {
      userId,
      promptSlug,
      ...(submissionId ? { id: submissionId } : {}),
    },
    orderBy: [
      { createdAt: "desc" },
      { id: "desc" },
    ],
    select: {
      essayText: true,
      targetWordCount: true,
      resultJson: true,
      createdAt: true,
    },
  });

  if (
    !submission ||
    submission.essayText.length > WRITING_GRADER_MAX_ESSAY_CHARS ||
    !targetWordCounts.has(submission.targetWordCount)
  ) {
    return null;
  }

  const result = toLearnerWritingGradeResult(submission.resultJson);
  const feedback = result ? null : toLearnerWritingFeedback(submission.resultJson);
  if (!result && !feedback && submission.resultJson !== null) return null;
  const reviewTimestamp = submission.createdAt.getTime();
  if (!isWritingReviewTimestamp(reviewTimestamp)) return null;

  return {
    ...(rubric ? { rubric } : {}),
    essayText: submission.essayText,
    targetWordCount: submission.targetWordCount as TargetWordCount,
    result,
    ...(feedback ? { feedback } : {}),
    reviewTimestamp,
  };
}
