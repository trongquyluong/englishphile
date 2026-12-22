import type { Prisma, Question } from "@prisma/client";
import { checkQuestionAnswer, getProblemStatusFromSubmission, getSubmissionStatus } from "@/lib/answer-checking";
import { learnerFeedbackForCorrectness } from "@/lib/dto/submission";
import { markRecommendationsCompletedForProblem } from "@/lib/recommendations";
import { createPracticeReviewSnapshot } from "@/lib/problems/review-snapshot";
import { MINIMIZED_SUBMISSION_ANSWERS } from "@/lib/security/submission-input";

function toJson(value: unknown) {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

export async function persistProblemSubmission(tx: Prisma.TransactionClient, {
  userId, problemId, questions, answers, submissionId, fingerprint, submittedAt,
}: {
  userId: string;
  problemId: string;
  questions: Question[];
  answers: Record<string, unknown>;
  submissionId?: string;
  fingerprint?: string;
  submittedAt: Date;
}) {
  const results = questions.map((question) => {
    const studentAnswer = answers?.[question.id] ?? "";
    const checked = checkQuestionAnswer(question, studentAnswer);
    return { question, studentAnswer, ...checked, reviewSnapshot: createPracticeReviewSnapshot(question, studentAnswer, checked.correctAnswer) };
  });
  const total = results.filter((result) => result.isCorrect !== null).length;
  const score = results.filter((result) => result.isCorrect === true).length;
  const status = getSubmissionStatus(results);
  const bestScore = total > 0 ? score / total : null;
  const created = await tx.submission.create({
    data: {
      ...(submissionId ? { id: submissionId } : {}),
      userId: userId,
      problemId: problemId,
      mode: "SINGLE_PROBLEM",
      status,
      score,
      total,
      createdAt: submittedAt,
      answers: toJson(fingerprint ? { version: 1, fingerprint } : MINIMIZED_SUBMISSION_ANSWERS),
      submissionAnswers: {
        create: results.map((result) => ({
          questionId: result.question.id,
          studentAnswer: toJson(result.studentAnswer),
          isCorrect: result.isCorrect,
          feedback: learnerFeedbackForCorrectness(result.isCorrect),
          reviewSnapshot: result.reviewSnapshot,
        })),
      },
    },
  });

  const existingStatus = await tx.userProblemStatus.findUnique({
    where: { userId_problemId: { userId: userId, problemId: problemId } },
  });
  await tx.userProblemStatus.upsert({
    where: { userId_problemId: { userId: userId, problemId: problemId } },
    create: {
      userId: userId,
      problemId: problemId,
      status: getProblemStatusFromSubmission(status),
      bestScore,
      attempts: 1,
      lastAttemptAt: submittedAt,
    },
    update: {
      status: getProblemStatusFromSubmission(status),
      bestScore: bestScore === null ? existingStatus?.bestScore : Math.max(existingStatus?.bestScore ?? 0, bestScore),
      attempts: { increment: 1 },
      lastAttemptAt: submittedAt,
    },
  });
  await markRecommendationsCompletedForProblem(userId, problemId, tx);
  return { submission: created, results, total, score, status };
}
