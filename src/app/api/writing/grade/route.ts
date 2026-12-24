import { readBoundedJson, RequestBodyLimitExceeded } from "@/lib/security/request-body";
import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getWritingGlobalDailyLimit,
  gradeEssay,
  isWritingGraderEnabled,
  WritingGraderError,
  writingGraderV2Enabled,
  writingPracticeV2Enabled,
} from "@/lib/ai/writing-grader";
import { gradePracticeWriting, PRACTICE_RUBRIC_VERSION } from "@/lib/ai/practice-writing";
import { getCurrentUser } from "@/lib/auth/session";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";
import { recordSubmissionActivity } from "@/lib/streak/service";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit, RATE_LIMITS, reserveRateLimits } from "@/lib/security/rate-limit";
import {
  reserveWritingQuota,
  markProviderStarted,
  releaseProviderStartedWritingReservation,
  cancelWritingReservation,
  getWritingQuotaStatus,
  persistCompletedWritingSubmission,
} from "@/lib/security/writing-quota";
import { getUtcQuotaKey } from "@/lib/security/writing-quota-core";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  countWords,
  isWritingReviewTimestamp,
  targetWordCountOptions,
  targetWordCountValues,
  WRITING_GRADER_MAX_ESSAY_CHARS,
  WRITING_GRADER_MAX_WORDS,
  writingMinimumWords,
} from "@/lib/writing-grader-shared";
import { isReviewOnlyWritingPrompt, mapEssayTypeToGraderValue } from "@/lib/writing-prompts";
import { resolveWritingPrompt } from "@/lib/gym/contest-projection.server";
import { getLatestWritingReview } from "@/lib/writing-review";
import { isWritingSubmissionId } from "@/lib/writing/revision";
import { getMockRevisionSource, getSavedMockRevision, mockRevisionInput } from "@/lib/writing/mock-revision.server";
import { gradeContestWriting } from "@/lib/timed-mock/grading";
import type { WritingGrade } from "@/lib/timed-mock/scoring";
import { getWritingUpgrades } from "@/lib/writing/upgrades.server";

// Grading calls the AI provider and can take longer than the default limit.
export const maxDuration = 240;

// Allow JSON escaping of each supported UTF-16 code unit plus the JSON envelope.
const MAX_WRITING_REQUEST_BYTES = WRITING_GRADER_MAX_ESSAY_CHARS * 6 + 4096;

const essayInput = z.object({
  targetWordCount: z.enum(targetWordCountValues),
  essayText: z.string().trim().min(1).max(WRITING_GRADER_MAX_ESSAY_CHARS),
  revisedFromId: z.string().refine(isWritingSubmissionId).optional(),
});
const requestSchema = essayInput.extend({
  promptSlug: z.string().min(1).max(256).optional(),
  mockRevision: mockRevisionInput.optional(),
}).refine(data => Boolean(data.promptSlug) !== Boolean(data.mockRevision), { path: ["promptSlug"] });

function errorResponse(message: string, status: number, remaining?: number) {
  return NextResponse.json(
    {
      error: message,
      ...(remaining === undefined ? {} : { remaining }),
    },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

async function readAuthoritativeRemaining(userId: string): Promise<number | undefined> {
  try {
    const quota = await getWritingQuotaStatus(userId);
    return Math.min(quota.total, Math.max(0, quota.remaining));
  } catch {
    console.error("[writing-grade]", { event: "quota-status-read-failure" });
    return undefined;
  }
}

async function learnerErrorResponse(
  userId: string,
  message: string,
  status: number,
  knownRemaining?: number,
) {
  const remaining =
    knownRemaining ?? (await readAuthoritativeRemaining(userId));
  return errorResponse(message, status, remaining);
}

async function releaseFailedGradeReservation(
  reservationId: string,
  userId: string,
): Promise<number | undefined> {
  const released = await releaseProviderStartedWritingReservation(
    reservationId,
    userId,
  );
  if (!released) {
    console.error("[writing-grade]", {
      event: "learner-reservation-release-not-confirmed",
    });
  }
  return readAuthoritativeRemaining(userId);
}

function validationMessage(error: z.ZodError): string {
  const fields = new Set(error.issues.map((issue) => String(issue.path[0] ?? "")));
  if (fields.has("promptSlug")) {
    return "Vui lòng chọn đề bài từ Gym Writing.";
  }
  if (fields.has("essayText")) {
    return "Vui lòng nhập bài viết của bạn vào ô bài làm.";
  }
  return "Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại form.";
}

const graderErrorResponses: Record<WritingGraderError["code"], { message: string; status: number }> = {
  NOT_CONFIGURED: { message: "Tính năng chấm bài Writing chưa sẵn sàng.", status: 503 },
  PROVIDER_RATE_LIMITED: {
    message: "Hệ thống chấm bài đang quá tải. Vui lòng đợi vài phút rồi thử lại.",
    status: 429,
  },
  CONTENT_BLOCKED: {
    message: "Hệ thống không thể xử lý bài viết này. Hãy kiểm tra lại nội dung và thử lại.",
    status: 422,
  },
  INVALID_RESPONSE: {
    message: "Không tạo được kết quả chấm hợp lệ. Vui lòng thử lại.",
    status: 502,
  },
  TIMEOUT: { message: "Hệ thống chấm phản hồi quá chậm. Vui lòng thử lại sau.", status: 504 },
  NETWORK_ERROR: {
    message: "Không kết nối được tới hệ thống chấm bài. Vui lòng thử lại sau.",
    status: 504,
  },
  PROVIDER_ERROR: {
    message: "Hệ thống chấm bài đang gặp sự cố. Vui lòng thử lại sau.",
    status: 502,
  },
};

export async function POST(request: Request) {
  // Validate request origin (CSRF protection)
  const originCheck = await validateRequestOrigin();
  if (!originCheck.valid) {
    return errorResponse(getOriginErrorMessage(), 403);
  }

  const user = await getCurrentUser();
  if (!user) {
    return errorResponse("Bạn cần đăng nhập để nộp bài Writing.", 401);
  }

  const admin = isContentAdminIdentity(user);
  const respond = (message: string, status: number, remaining?: number) =>
    admin ? errorResponse(message, status) : learnerErrorResponse(user.id, message, status, remaining);
  if (!admin) {
    const admission = await reserveRateLimits([
      RATE_LIMITS.WRITING_GRADE(user.id), RATE_LIMITS.WRITING_GRADE_GLOBAL,
    ], { pruneExpired: true });
    if (admission.status === "infrastructure-error") {
      return errorResponse("Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.", 503);
    }
    if (admission.status === "rate-limited") {
      return errorResponse("Bạn đã gửi bài quá nhanh. Vui lòng thử lại sau ít phút.", 429);
    }
  }

  let body: unknown;
  try {
    body = await readBoundedJson(request, MAX_WRITING_REQUEST_BYTES);
  } catch (error) {
    if (error instanceof RequestBodyLimitExceeded) {
      return errorResponse("Dữ liệu gửi lên vượt giới hạn dung lượng.", 413);
    }
    return errorResponse("Dữ liệu gửi lên không hợp lệ.", 400);
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(validationMessage(parsed.error), 400);
  }

  const { promptSlug, mockRevision, revisedFromId } = parsed.data;
  if (promptSlug && isReviewOnlyWritingPrompt(promptSlug)) {
    return errorResponse("Đề này chỉ còn mở cho lượt đã lưu.", 410);
  }

  const enabled = isWritingGraderEnabled(admin);
  const v2 = admin || writingPracticeV2Enabled();
  const gradingAvailable = enabled && v2;

  const mock = mockRevision ? await getMockRevisionSource(user.id, mockRevision) : null;
  if (mockRevision && (!mock || (revisedFromId && !await getSavedMockRevision(user.id, mock, revisedFromId)))) {
    return errorResponse("Không tìm thấy bản viết trước.", 404);
  }
  if (promptSlug && revisedFromId && !await getLatestWritingReview(user.id, promptSlug, revisedFromId)) {
    return errorResponse("Không tìm thấy bản viết trước.", 404);
  }
  if (((mockRevision || revisedFromId) && !gradingAvailable) || (mock && !writingGraderV2Enabled())) {
    return respond("Tính năng chấm bản viết lại chưa sẵn sàng.", 503);
  }

  const prompt = promptSlug ? await resolveWritingPrompt(promptSlug) : null;
  const storageSlug = mock?.storageSlug ?? prompt?.slug;
  if (!storageSlug) {
    return respond("Đề bài không hợp lệ. Vui lòng chọn đề từ Gym Writing.", 400);
  }

  const rubric = prompt && "rubric" in prompt && typeof prompt.rubric === "string" ? prompt.rubric : undefined;
  // The stable slug resolves projected prompts from TimedMockPaper. Keep the
  // legacy required column empty for those submissions.
  const promptText = prompt && !("task" in prompt) ? prompt.statement : "";
  if (!enabled && !rubric) {
    return respond("Tính năng chấm bài Writing chưa sẵn sàng.", 503);
  }

  const wordCount = countWords(parsed.data.essayText);
  const minimumWords = mock ? Math.min(mock.task.description.length?.min ?? 80, 80)
    : writingMinimumWords(rubric ? prompt?.targetWordCount : undefined);
  if (wordCount < minimumWords) {
    return respond(
      `Bài viết hiện có ${wordCount} từ — quá ngắn để chấm chính xác. Hãy viết ít nhất ${minimumWords} từ.`,
      400,
    );
  }
  if (wordCount > WRITING_GRADER_MAX_WORDS) {
    return respond(
      `Bài viết hiện có ${wordCount} từ — vượt giới hạn ${WRITING_GRADER_MAX_WORDS} từ cho mỗi lần chấm. Hãy rút gọn bớt.`,
      400,
    );
  }

  if (prompt && rubric && !gradingAvailable) {
    try {
      const id = "writing_ungraded_" + createHash("sha256")
        .update(JSON.stringify([user.id, prompt.slug, parsed.data.essayText]))
        .digest("hex");
      const submission = await prisma.writingSubmission.upsert({
        where: { id },
        update: {},
        create: {
          id,
          userId: user.id,
          promptSlug: prompt.slug,
          promptText,
          essayType: prompt.essayType,
          targetWordCount: parsed.data.targetWordCount,
          essayText: parsed.data.essayText,
        },
        select: { createdAt: true },
      });
      await recordSubmissionActivity(user.id, "writing", submission.createdAt);
      return NextResponse.json({
        saved: true, reviewTimestamp: submission.createdAt.getTime(),
      }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return errorResponse("Chưa thể lưu bài viết. Vui lòng thử lại.", 503);
    }
  }

  let reservationId: string | undefined;
  let dailyLimit: number | null = null;
  if (!admin) {
    const reservation = await reserveWritingQuota(user.id);
    if (!reservation.allowed) {
      if (reservation.reason === "infrastructure-error") {
        return respond("Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.", 503);
      }
      return respond("Bạn đã dùng hết 2 lượt chấm Writing hôm nay. Hãy quay lại vào ngày mai.", 429, reservation.remaining);
    }
    reservationId = reservation.reservationId;
    dailyLimit = getWritingGlobalDailyLimit();
    if (!dailyLimit) {
      await cancelWritingReservation(reservationId, user.id);
      return respond("Tính năng chấm bài Writing tạm thời chưa sẵn sàng.", 503);
    }
    const globalDailyAllowance = await checkConfiguredRateLimit(
      RATE_LIMITS.WRITING_GRADE_DAILY_GLOBAL(getUtcQuotaKey(new Date()), dailyLimit),
    );
    if (globalDailyAllowance.status !== "allowed") {
      await cancelWritingReservation(reservationId, user.id);
      if (globalDailyAllowance.status === "infrastructure-error") {
        return respond("Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.", 503);
      }
      return respond("Hệ thống đã dùng hết lượt chấm bài hôm nay. Hãy quay lại vào ngày mai.", 429);
    }
    // Keep cleanup from reclaiming the learner's slot while the provider is running.
    if (!await markProviderStarted(reservationId, user.id)) {
      await cancelWritingReservation(reservationId, user.id);
      return respond("Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.", 503);
    }
  }

  const target = v2 ? targetWordCountOptions.find(option => option.label === prompt?.targetWordCount)?.value
    ?? parsed.data.targetWordCount : parsed.data.targetWordCount;
  const providerDailyLimit = dailyLimit;
  let graded: Awaited<ReturnType<typeof gradeEssay>> | undefined;
  let mockGrade: WritingGrade | undefined;
  try {
    // Call AI grader OUTSIDE the database transaction
    const provider = {
      rateLimitExempt: admin,
      authorizeFallback: providerDailyLimit ? async () => {
        const allowance = await reserveRateLimits([
          RATE_LIMITS.WRITING_GRADE(user.id), RATE_LIMITS.WRITING_GRADE_GLOBAL,
          RATE_LIMITS.WRITING_GRADE_DAILY_GLOBAL(getUtcQuotaKey(new Date()), providerDailyLimit),
        ], { pruneExpired: true });
        if (allowance.status !== "allowed") {
          throw new WritingGraderError(allowance.status === "rate-limited" ? "PROVIDER_RATE_LIMITED" : "PROVIDER_ERROR",
            "Writing provider admission failed");
        }
      } : undefined,
    };
    if (mock) {
      [mockGrade] = await gradeContestWriting([{ ...mock.task, text: parsed.data.essayText }], mock.paper,
        provider.authorizeFallback, provider.rateLimitExempt);
      if (!mockGrade?.feedback) throw new WritingGraderError("INVALID_RESPONSE", "Missing revision feedback");
    } else if (prompt) {
      const essayType = mapEssayTypeToGraderValue(prompt.essayType);
      graded = rubric
        ? await gradePracticeWriting({ ...prompt, rubric }, parsed.data.essayText, provider)
        : await gradeEssay({
          prompt: prompt.statement,
          essayType: essayType as "opinion" | "discussion" | "advantage-disadvantage" | "outweigh" | "cause-effect-solution" | "double-question" | "other",
          targetWordCount: target,
          ...(v2 ? {
            bankWordTarget: prompt.targetWordCount ?? null,
            writingFormat: prompt.writingFormat,
          } : {}),
          essayText: parsed.data.essayText,
        }, provider);
    }
  } catch (error) {
    const remaining = reservationId ? await releaseFailedGradeReservation(reservationId, user.id) : undefined;
    if (error instanceof WritingGraderError) {
      const mapped = graderErrorResponses[error.code];
      return errorResponse(mapped.message, mapped.status, remaining);
    }

    console.error("[writing-grade]", {
      event: "unexpected-pre-persistence-failure",
    });
    return errorResponse(
      "Có lỗi xảy ra khi chấm bài. Bản nháp của bạn vẫn được giữ để thử lại.",
      500,
      remaining,
    );
  }

  try {
    // Persist the submission and COMPLETED transition atomically after the
    // provider returns a validated, normalized result.
    const { model, ...result } = graded ?? {};
    const revision = revisedFromId ? { revision: { version: 1, revisedFromId } } : {};
    const data = {
      promptSlug: storageSlug,
      promptText,
      essayType: prompt?.essayType ?? mock?.task.description.genre ?? "other",
      targetWordCount: target,
      essayText: parsed.data.essayText,
      resultJson: (mockGrade ? { mockGrade, ...revision } : v2 ? {
        ...result, ...revision, grader: {
          schemaVersion: 2, promptVersion: rubric ? "practice-writing-bands-v2" : "practice-writing-v2",
          rubricVersion: rubric ? PRACTICE_RUBRIC_VERSION : "practice-30-v1",
          model, wordCount, bankWordTarget: prompt?.targetWordCount ?? null,
        },
      } : result) as unknown as Prisma.InputJsonValue,
    };
    const submission = reservationId ? await persistCompletedWritingSubmission(reservationId, user.id, data)
      : await prisma.writingSubmission.create({ data: { ...data, userId: user.id }, select: { id: true, createdAt: true } });
    const reviewTimestamp = submission.createdAt.getTime();
    await recordSubmissionActivity(user.id, "writing", submission.createdAt);
    const timestampValid = isWritingReviewTimestamp(reviewTimestamp);
    if (!timestampValid) {
      console.error("[writing-grade]", {
        event: "persistence-timestamp-invalid",
      });
    }

    const remaining = admin ? undefined : await readAuthoritativeRemaining(user.id);
    const upgrades = graded ? await getWritingUpgrades(user.id, graded).catch(() => undefined) : undefined;
    return NextResponse.json({
      ...(mockGrade ? { saved: true } : { result, upgrades }),
      submissionId: submission.id,
      ...(timestampValid ? { reviewTimestamp } : {}),
      ...(remaining === undefined ? {} : { remaining }),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    console.error("[writing-grade]", { event: "persistence-failure" });
    const remaining = reservationId ? await releaseFailedGradeReservation(reservationId, user.id) : undefined;
    return errorResponse(
      "Chưa thể lưu kết quả chấm. Bản nháp của bạn vẫn được giữ để thử lại.",
      500,
      remaining,
    );
  }
}
