import { gymPracticeProblemWhere, gymQuestionUnavailable } from "@/lib/gym/publication";
import { NextResponse } from "next/server";
import { createHash, createHmac } from "node:crypto";
import { checkQuestionAnswer, getSubmissionStatus } from "@/lib/answer-checking";
import { getCurrentUser } from "@/lib/auth/session";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { prisma } from "@/lib/prisma";
import { recordGymActivity, type DailyChallengeSubmission } from "@/lib/daily-challenge/service";
import { isTimedPractice } from "@/lib/problems/timed-practice";
import { persistProblemSubmission } from "@/lib/problems/persist-submission";
import { listeningKeyForReview } from "@/lib/problems/listening-review";
import { practiceAnswerForReview, practiceReviewQuestionSelect } from "@/lib/problems/practice-review";
import { readingChoiceForReview } from "@/lib/problems/reading-review";
import { toSubmissionResultDTO } from "@/lib/dto/submission";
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

class QuestionSetChangedError extends Error {}
class TimedPracticeRequired extends Error {}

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

  const gymReview = request.headers.get("X-Englishphile-Review") === "gym";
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
          include: { question: { select: practiceReviewQuestionSelect } },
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
    await recordGymActivity(user!.id, saved.createdAt, [saved]);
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
        practiceReview: gymReview && problemPublished && answer.question?.contentStatus === "PUBLISHED" ? practiceAnswerForReview(answer.question, answer.studentAnswer) : undefined,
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
      problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere },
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
    submission: DailyChallengeSubmission & { createdAt: Date };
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
          where: { problemId: body.problemId, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED", ...gymPracticeProblemWhere } },
          orderBy: { orderIndex: "asc" },
          include: { problem: { select: { skillType: true, estimatedMinutes: true } } },
        });
        const problem = currentQuestions[0]?.problem;
        if (problem && isTimedPractice(problem.skillType, problem.estimatedMinutes)) throw new TimedPracticeRequired();
        if (!currentQuestions.length || gymQuestionUnavailable(currentQuestions) || questionSetVersion(currentQuestions, getAuthSecret()) !== body.questionSetVersion) {
          throw new QuestionSetChangedError();
        }
        await requireLearnerProblemsAvailable(tx, [body.problemId]);
        requireAnswerKeysBelongToQuestions(body.answers, currentQuestions.map((question) => question.id));
        requireSupportedQuestionAnswerShapes(body.answers, currentQuestions);
        return persistProblemSubmission(tx, {
          userId: user.id, problemId: body.problemId, questions: currentQuestions, answers: body.answers,
          submissionId, fingerprint, submittedAt: new Date(),
        });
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
      if (error instanceof TimedPracticeRequired) return NextResponse.json({ code: "TIMED_PRACTICE_REQUIRED", error: "Hãy tải lại bài để mở lượt làm có giới hạn thời gian." }, { status: 409 });
      if (error instanceof ListeningLearnerUnavailableError) return NextResponse.json({ error: "Bài luyện không khả dụng." }, { status: 404 });
      if (error instanceof PracticeSubmissionInputError) {
        return NextResponse.json({ error: "Dữ liệu bài làm không hợp lệ." }, { status: 400 });
      }
      throw error;
    }
  }

  const { submission, results, total, score, status } = outcome;
  await recordGymActivity(user.id, submission.createdAt, [submission]);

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
      practiceReview: gymReview ? practiceAnswerForReview(result.question, result.studentAnswer) : undefined,
    })),
    listeningTranscripts,
  });

  return NextResponse.json(response);
}
