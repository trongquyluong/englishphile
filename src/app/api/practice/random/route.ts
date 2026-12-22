import { getAuthSecret } from "@/lib/config";
import { normalizeReviewAnswerKey } from "@/lib/submission-review-data";
import { createPracticeReviewSnapshot } from "@/lib/problems/review-snapshot";
import { practiceQuestionSetVersion } from "@/lib/question-set-version";
import { gymPracticeProblemWhere } from "@/lib/gym/publication";
import { NextResponse } from "next/server";
import { checkQuestionAnswer, getProblemStatusFromSubmission, getSubmissionStatus } from "@/lib/answer-checking";
import { getCurrentUser } from "@/lib/auth/session";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { prisma } from "@/lib/prisma";
import { recordGymActivity, type DailyChallengeSubmission } from "@/lib/daily-challenge/service";
import { learnerFeedbackForCorrectness, toRandomPracticeResultDTO } from "@/lib/dto/submission";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { ListeningLearnerUnavailableError, requireLearnerProblemsAvailable } from "@/lib/listening-learner-access";
import {
  PracticeSubmissionInputError,
  MINIMIZED_SUBMISSION_ANSWERS,
  parseRandomPracticeSubmissionBody,
  readBoundedPracticeRequestBody,
  requireAnswerKeysBelongToQuestions,
  requireExactQuestionSet,
  requireSupportedQuestionAnswerShapes,
} from "@/lib/security/submission-input";

class QuestionSetChanged extends Error {}

function toJson(value: unknown) {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

export async function POST(request: Request) {
  // Validate request origin (CSRF protection for Route Handlers)
  const originCheck = await validateRequestOrigin();
  if (!originCheck.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const limit = await checkConfiguredRateLimit(RATE_LIMITS.RANDOM_PRACTICE(user.id));
  if (limit.status === "infrastructure-error") {
    return NextResponse.json({ error: "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau." }, { status: 503 });
  }
  if (limit.status === "rate-limited") {
    return NextResponse.json({ error: "Bạn nộp bài quá nhanh. Vui lòng thử lại sau." }, { status: 429 });
  }

  let body: ReturnType<typeof parseRandomPracticeSubmissionBody>;
  try {
    body = parseRandomPracticeSubmissionBody(await readBoundedPracticeRequestBody(request));
  } catch (error) {
    if (error instanceof PracticeSubmissionInputError) {
      return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    }
    throw error;
  }

  const questionIds = body.questionIds;
  const questions = await prisma.question.findMany({
    where: { id: { in: questionIds }, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere } },
    orderBy: { orderIndex: "asc" },
  });

  try {
    requireExactQuestionSet(questionIds, questions.map((question) => question.id));
    requireAnswerKeysBelongToQuestions(body.answers, questionIds);
    requireSupportedQuestionAnswerShapes(body.answers, questions);
  } catch (error) {
    if (error instanceof PracticeSubmissionInputError) {
      return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    }
    throw error;
  }

  const submittedAt = new Date();
  let results: Array<{ question: (typeof questions)[number]; studentAnswer: unknown; reviewSnapshot: ReturnType<typeof createPracticeReviewSnapshot> } & ReturnType<typeof checkQuestionAnswer>>;
  let completedSubmissions: DailyChallengeSubmission[];
  try {
    ({ results, completedSubmissions } = await prisma.$transaction(async (tx) => {
    // Repeat eligibility and answer validation against the transaction's
    // snapshot so withdrawn or edited questions cannot be scored from stale data.
    const currentQuestions = await tx.question.findMany({
      where: { id: { in: questionIds }, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere } },
      orderBy: { orderIndex: "asc" },
    });
    if (practiceQuestionSetVersion(currentQuestions, getAuthSecret()) !== body.questionSetVersion) {
      throw new QuestionSetChanged();
    }
    requireExactQuestionSet(questionIds, currentQuestions.map((question) => question.id));
    requireSupportedQuestionAnswerShapes(body.answers, currentQuestions);
    await requireLearnerProblemsAvailable(tx, currentQuestions.map((question) => question.problemId));
    const currentResults = currentQuestions.map((question) => {
      const studentAnswer = body.answers?.[question.id] ?? "";
      const checked = checkQuestionAnswer(question, studentAnswer);
      return { question, studentAnswer, ...checked, reviewSnapshot: createPracticeReviewSnapshot(question, studentAnswer, checked.correctAnswer) };
    });
    const groups = new Map<string, typeof currentResults>();
    for (const result of currentResults) {
      const group = groups.get(result.question.problemId) ?? [];
      group.push(result);
      groups.set(result.question.problemId, group);
    }
    // A random session can contain only a subset of a problem. Compare it to
    // the same published-question set used by single-problem submission.
    const publishedQuestions = await tx.question.findMany({
      where: {
        problemId: { in: [...groups.keys()] },
        contentStatus: "PUBLISHED",
        problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere },
      },
      select: { id: true, problemId: true },
    });
    const completed: DailyChallengeSubmission[] = [];
    for (const [problemId, group] of groups) {
      const publishedIds = publishedQuestions.filter((question) => question.problemId === problemId).map((question) => question.id);
      const selectedIds = new Set(group.map((result) => result.question.id));
      const completeProblem = publishedIds.length > 0 && publishedIds.length === selectedIds.size &&
        publishedIds.every((id) => selectedIds.has(id));
      const total = group.filter((result) => result.isCorrect !== null).length;
      const score = group.filter((result) => result.isCorrect === true).length;
      const status = getSubmissionStatus(group);
      const bestScore = total > 0 ? score / total : null;

      const submission = await tx.submission.create({
        data: {
          userId: user.id,
          problemId,
          mode: "RANDOM_PRACTICE",
          status,
          score,
          total,
          answers: toJson(MINIMIZED_SUBMISSION_ANSWERS),
          createdAt: submittedAt,
          submissionAnswers: {
            create: group.map((result) => ({
              questionId: result.question.id,
              studentAnswer: toJson(result.studentAnswer),
              isCorrect: result.isCorrect,
              feedback: learnerFeedbackForCorrectness(result.isCorrect),
              reviewSnapshot: result.reviewSnapshot,
            })),
          },
        },
      });
      if (completeProblem) completed.push({ id: submission.id, problemId, score, total });

      const existing = await tx.userProblemStatus.findUnique({
        where: { userId_problemId: { userId: user.id, problemId } },
      });
      const partialStatus = existing?.status && existing.status !== "NOT_ATTEMPTED" ? existing.status : "ATTEMPTED";
      await tx.userProblemStatus.upsert({
        where: { userId_problemId: { userId: user.id, problemId } },
        create: {
          userId: user.id,
          problemId,
          status: completeProblem ? getProblemStatusFromSubmission(status) : "ATTEMPTED",
          bestScore: completeProblem ? bestScore : null,
          attempts: 1,
          lastAttemptAt: new Date(),
        },
        update: {
          status: completeProblem ? getProblemStatusFromSubmission(status) : partialStatus,
          bestScore: !completeProblem || bestScore === null ? existing?.bestScore : Math.max(existing?.bestScore ?? 0, bestScore),
          attempts: { increment: 1 },
          lastAttemptAt: new Date(),
        },
      });
    }
    return { results: currentResults, completedSubmissions: completed };
    }, { isolationLevel: "Serializable" }));
  } catch (error) {
    if (error instanceof QuestionSetChanged) {
      return NextResponse.json({ code: "QUESTION_SET_CHANGED", error: "Nội dung đã thay đổi." }, { status: 409 });
    }
    if (error instanceof ListeningLearnerUnavailableError) return NextResponse.json({ error: "Bài luyện không khả dụng." }, { status: 404 });
    if (error instanceof PracticeSubmissionInputError) {
      return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    }
    throw error;
  }

  const total = results.filter((result) => result.isCorrect !== null).length;
  const score = results.filter((result) => result.isCorrect === true).length;

  // Release official display keys from the committed grading snapshots.
  const response = toRandomPracticeResultDTO({
    status: getSubmissionStatus(results),
    score,
    total,
    answers: results.map((result) => ({
      questionId: result.question.id,
      isCorrect: result.isCorrect,
      explanation: result.reviewSnapshot.explanation,
      reviewKey: normalizeReviewAnswerKey(result.reviewSnapshot),
    })),
  });

  await recordGymActivity(user.id, submittedAt, completedSubmissions);
  return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
}
