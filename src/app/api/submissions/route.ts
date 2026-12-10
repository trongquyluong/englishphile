import { NextResponse } from "next/server";
import { createHash, createHmac } from "node:crypto";
import { checkQuestionAnswer, getProblemStatusFromSubmission, getSubmissionStatus } from "@/lib/answer-checking";
import { getCurrentUser } from "@/lib/auth/session";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { prisma } from "@/lib/prisma";
import { markRecommendationsCompletedForProblem } from "@/lib/recommendations";
import { listeningKeyForReview } from "@/lib/problems/listening-review";
import { readingChoiceForReview } from "@/lib/problems/reading-review";
import { learnerFeedbackForCorrectness, toSubmissionResultDTO } from "@/lib/dto/submission";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { questionSetVersion } from "@/lib/question-set-version";
import { getAuthSecret } from "@/lib/config";
import { ListeningLearnerUnavailableError, requireLearnerProblemsAvailable } from "@/lib/listening-learner-access";
import {
  getPracticeListeningTranscriptReviews,
  type ListeningTranscriptReviewDTO,
} from "@/lib/listening-transcript-review";
import {
  PracticeSubmissionInputError,
  MINIMIZED_SUBMISSION_ANSWERS,
  parseSingleProblemSubmissionBody,
  readBoundedPracticeRequestBody,
  requireAnswerKeysBelongToQuestions,
  requireSupportedQuestionAnswerShapes,
} from "@/lib/security/submission-input";
import {
  SUBMISSION_RETRY_POLICY,
  computeRetryBackoffMs,
  isSerializationFailureError,
  isSubmissionPrimaryKeyConflict,
  isUserProblemStatusUniqueConflict,
} from "@/lib/submission-retry";

function toJson(value: unknown) {
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}

class QuestionSetChangedError extends Error {}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, canonical(entry)]));
  return value;
}

function questionSetChangedResponse() {
  return NextResponse.json({ code: "QUESTION_SET_CHANGED", error: "Nội dung bài đã thay đổi. Hãy tải lại trang trước khi làm lại." }, { status: 409 });
}

function retryableSubmissionResponse() {
  return NextResponse.json(
    {
      code: "SUBMISSION_RETRYABLE",
      retryable: true,
      error: "Hệ thống đang bận, bài làm của bạn vẫn được giữ nguyên. Hãy thử nộp lại.",
    },
    { status: 503, headers: { "Retry-After": "1" } },
  );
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

  const limit = await checkConfiguredRateLimit(RATE_LIMITS.SUBMISSION(user.id));
  if (limit.status === "infrastructure-error") {
    return NextResponse.json({ error: "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau." }, { status: 503 });
  }
  if (limit.status === "rate-limited") {
    return NextResponse.json({ error: "Bạn nộp bài quá nhanh. Vui lòng thử lại sau." }, { status: 429 });
  }

  let body: ReturnType<typeof parseSingleProblemSubmissionBody>;
  try {
    body = parseSingleProblemSubmissionBody(await readBoundedPracticeRequestBody(request));
  } catch (error) {
    if (error instanceof PracticeSubmissionInputError) {
      return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    }
    throw error;
  }

  const submissionId = body.attemptId ? `practice_${createHash("sha256").update(JSON.stringify([user.id, body.attemptId.toLowerCase()])).digest("hex")}` : undefined;
  const fingerprint = submissionId ? createHmac("sha256", getAuthSecret()).update(JSON.stringify(canonical({ problemId: body.problemId, questionSetVersion: body.questionSetVersion, answers: body.answers }))).digest("hex") : undefined;
  async function replay() {
    if (!submissionId) return null;
    const saved = await prisma.submission.findUnique({
      where: { id: submissionId },
      include: {
        problem: { select: { contentStatus: true } },
        submissionAnswers: {
          orderBy: { question: { orderIndex: "asc" } },
          include: { question: { select: { contentStatus: true, explanation: true, type: true, answer: true, options: true } } },
        },
      },
    });
    if (!saved) return null;
    const metadata = saved.answers;
    if (saved.userId !== user!.id || saved.problemId !== body.problemId || saved.mode !== "SINGLE_PROBLEM" || !metadata || typeof metadata !== "object" || Array.isArray(metadata) || !("fingerprint" in metadata) || metadata.fingerprint !== fingerprint || saved.score === null || saved.total === null) {
      return NextResponse.json({ code: "ATTEMPT_CONFLICT", error: "Lượt nộp không khớp. Vui lòng tải lại trang." }, { status: 409 });
    }
    let listeningTranscripts: ListeningTranscriptReviewDTO[] = [];
    try { listeningTranscripts = await getPracticeListeningTranscriptReviews({ submissionId, userId: user!.id }); } catch { console.error("LISTENING_TRANSCRIPT_REVIEW_FAILED"); }
    const problemPublished = saved.problem?.contentStatus === "PUBLISHED";
    return NextResponse.json(toSubmissionResultDTO({
      submissionId,
      status: saved.status,
      score: saved.score,
      total: saved.total,
      answers: saved.submissionAnswers.map((answer) => ({
        questionId: answer.questionId,
        isCorrect: answer.isCorrect,
        explanation:
          problemPublished && answer.question?.contentStatus === "PUBLISHED"
            ? answer.question.explanation
            : null,
        listeningKey: problemPublished && answer.question?.contentStatus === "PUBLISHED" ? listeningKeyForReview(answer.question) : undefined,
        readingReview: problemPublished && answer.question?.contentStatus === "PUBLISHED"
          ? readingChoiceForReview(answer.question, answer.studentAnswer)
          : undefined,
      })),
      listeningTranscripts,
    }));
  }
  const previous = await replay();
  if (previous) return previous;

  const questions = await prisma.question.findMany({
    where: {
      problemId: body.problemId,
      contentStatus: "PUBLISHED",
      problem: { contentStatus: "PUBLISHED" },
    },
    orderBy: { orderIndex: "asc" },
  });

  if (questions.length === 0 || questionSetVersion(questions, getAuthSecret()) !== body.questionSetVersion) {
    return questionSetChangedResponse();
  }

  try {
    requireAnswerKeysBelongToQuestions(body.answers, questions.map((question) => question.id));
    requireSupportedQuestionAnswerShapes(body.answers, questions);
  } catch (error) {
    if (error instanceof PracticeSubmissionInputError) {
      return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
    }
    throw error;
  }

  let outcome: {
    submission: { id: string };
    results: Array<{ question: (typeof questions)[number]; studentAnswer: unknown } & ReturnType<typeof checkQuestionAnswer>>;
    total: number;
    score: number;
    status: ReturnType<typeof getSubmissionStatus>;
  };

  async function replayAfterDuplicateConflict() {
    for (let poll = 0; poll < 10; poll += 1) {
      const saved = await replay();
      if (saved) return saved;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return retryableSubmissionResponse();
  }

  // Bounds when a retry transaction may start. Prisma applies its own maxWait and
  // timeout to each transaction once started, so this is not a hard ceiling on
  // end-to-end request duration.
  const retryDeadlineAt = Date.now() + SUBMISSION_RETRY_POLICY.maxTotalMs;
  let retryCount = 0;

  while (true) {
    if (retryCount > 0 && Date.now() >= retryDeadlineAt) {
      if (submissionId) {
        const saved = await replay();
        if (saved) return saved;
      }
      console.warn("SUBMISSION_TX_RETRY", { retries: retryCount, exhausted: true });
      return retryableSubmissionResponse();
    }
    try {
      outcome = await prisma.$transaction(async (tx) => {
        const currentQuestions = await tx.question.findMany({
          where: { problemId: body.problemId, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED" } },
          orderBy: { orderIndex: "asc" },
        });
        if (!currentQuestions.length || questionSetVersion(currentQuestions, getAuthSecret()) !== body.questionSetVersion) {
          throw new QuestionSetChangedError();
        }
        await requireLearnerProblemsAvailable(tx, [body.problemId]);
        requireAnswerKeysBelongToQuestions(body.answers, currentQuestions.map((question) => question.id));
        requireSupportedQuestionAnswerShapes(body.answers, currentQuestions);
        const results = currentQuestions.map((question) => {
          const studentAnswer = body.answers?.[question.id] ?? "";
          return { question, studentAnswer, ...checkQuestionAnswer(question, studentAnswer) };
        });
        const total = results.filter((result) => result.isCorrect !== null).length;
        const score = results.filter((result) => result.isCorrect === true).length;
        const status = getSubmissionStatus(results);
        const bestScore = total > 0 ? score / total : null;
        const created = await tx.submission.create({
          data: {
            ...(submissionId ? { id: submissionId } : {}),
            userId: user.id,
            problemId: body.problemId,
            mode: "SINGLE_PROBLEM",
            status,
            score,
            total,
            answers: toJson(fingerprint ? { version: 1, fingerprint } : MINIMIZED_SUBMISSION_ANSWERS),
            submissionAnswers: {
              create: results.map((result) => ({
                questionId: result.question.id,
                studentAnswer: toJson(result.studentAnswer),
                isCorrect: result.isCorrect,
                feedback: learnerFeedbackForCorrectness(result.isCorrect),
              })),
            },
          },
        });

        const existingStatus = await tx.userProblemStatus.findUnique({
          where: { userId_problemId: { userId: user.id, problemId: body.problemId } },
        });
        await tx.userProblemStatus.upsert({
          where: { userId_problemId: { userId: user.id, problemId: body.problemId } },
          create: {
            userId: user.id,
            problemId: body.problemId,
            status: getProblemStatusFromSubmission(status),
            bestScore,
            attempts: 1,
            lastAttemptAt: new Date(),
          },
          update: {
            status: getProblemStatusFromSubmission(status),
            bestScore: bestScore === null ? existingStatus?.bestScore : Math.max(existingStatus?.bestScore ?? 0, bestScore),
            attempts: { increment: 1 },
            lastAttemptAt: new Date(),
          },
        });
        await markRecommendationsCompletedForProblem(user.id, body.problemId, tx);
        return { submission: created, results, total, score, status };
      // RepeatableRead gives one consistent MVCC snapshot for Question/Problem
      // validation (questionSetVersion + Listening boundary) and aborts same-user
      // concurrent updates to UserProblemStatus with P2034 (retried above), while
      // avoiding cross-user SIREAD predicate-lock false positives on shared index
      // pages under PostgreSQL Serializable.
      }, { isolationLevel: "RepeatableRead" });
      if (retryCount > 0) {
        console.warn("SUBMISSION_TX_RETRY", { retries: retryCount, exhausted: false });
      }
      break;
    } catch (error) {
      if (submissionId && isSubmissionPrimaryKeyConflict(error)) {
        return replayAfterDuplicateConflict();
      }
      if (isSerializationFailureError(error) || isUserProblemStatusUniqueConflict(error)) {
        if (submissionId) {
          const saved = await replay();
          if (saved) return saved;
        }
        const remainingMs = retryDeadlineAt - Date.now();
        if (retryCount < SUBMISSION_RETRY_POLICY.maxRetries && remainingMs > 0) {
          const delayMs = computeRetryBackoffMs(retryCount, remainingMs);
          if (delayMs > 0) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
          }
          if (Date.now() >= retryDeadlineAt) {
            if (submissionId) {
              const saved = await replay();
              if (saved) return saved;
            }
            console.warn("SUBMISSION_TX_RETRY", { retries: retryCount, exhausted: true });
            return retryableSubmissionResponse();
          }
          retryCount += 1;
          continue;
        }
        console.warn("SUBMISSION_TX_RETRY", { retries: retryCount, exhausted: true });
        return retryableSubmissionResponse();
      }
      if (error instanceof QuestionSetChangedError) return questionSetChangedResponse();
      if (error instanceof ListeningLearnerUnavailableError) return NextResponse.json({ error: "Bài luyện không khả dụng." }, { status: 404 });
      if (error instanceof PracticeSubmissionInputError) {
        return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
      }
      throw error;
    }
  }

  const { submission, results, total, score, status } = outcome;

  let listeningTranscripts: ListeningTranscriptReviewDTO[] = [];
  try {
    listeningTranscripts = await getPracticeListeningTranscriptReviews({
      submissionId: submission.id,
      userId: user.id,
    });
  } catch {
    console.error("LISTENING_TRANSCRIPT_REVIEW_FAILED");
  }

  // Only the completed attempt can disclose its Reading review choices.
  const response = toSubmissionResultDTO({
    submissionId: submission.id,
    status,
    score,
    total,
    answers: results.map((result) => ({
      questionId: result.question.id,
      isCorrect: result.isCorrect,
      explanation: result.question.explanation,
      listeningKey: listeningKeyForReview(result.question),
      readingReview: readingChoiceForReview(result.question, result.studentAnswer),
    })),
    listeningTranscripts,
  });

  return NextResponse.json(response);
}
