import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { classifySafeError } from "@/lib/operations/safe-error";
import { ListeningLearnerUnavailableError } from "@/lib/listening-learner-access";
import { TimedPracticeUnavailable, updateTimedPractice } from "@/lib/problems/timed-practice.server";
import { validateRequestOrigin } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { parsePracticeAnswerMap, PracticeSubmissionInputError, readBoundedPracticeRequestBody } from "@/lib/security/submission-input";

const version = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().uuid();
const inputSchema = z.discriminatedUnion("operation", [
  z.strictObject({ operation: z.literal("read") }),
  z.strictObject({ operation: z.literal("start"), version, previousId: id.optional(), answers: z.record(z.string(), z.unknown()).optional() }),
  z.strictObject({ operation: z.literal("save"), id, revision: z.int().nonnegative(), answers: z.record(z.string(), z.unknown()) }),
  z.strictObject({ operation: z.literal("submit"), id, revision: z.int().nonnegative(), answers: z.record(z.string(), z.unknown()) }),
]);

function json(body: object, status = 200, retryAfter?: number) {
  const headers = { "Cache-Control": "no-store", ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) };
  return NextResponse.json(body, { status, headers });
}

export async function POST(request: Request, { params }: { params: Promise<{ problemId: string }> }) {
  if (!(await validateRequestOrigin()).valid) return json({ error: "Yêu cầu không hợp lệ." }, 403);
  const user = await getCurrentUser();
  if (!user) return json({ error: "Phiên đăng nhập đã hết hạn." }, 401);
  const { problemId } = await params;
  if (!problemId || Buffer.byteLength(problemId, "utf8") > 128) return json({ error: "Bài luyện không khả dụng." }, 404);

  try {
    const input = inputSchema.parse(JSON.parse(await readBoundedPracticeRequestBody(request)));
    if (input.operation === "start" || input.operation === "submit") {
      const limit = await checkConfiguredRateLimit(RATE_LIMITS.SUBMISSION(user.id));
      if (limit.status === "rate-limited") return json({ error: "Chưa thể xử lý lượt làm. Hãy thử lại." }, 429, limit.retryAfterSeconds);
      if (limit.status !== "allowed") return json({ error: "Chưa thể xử lý lượt làm. Hãy thử lại." }, 503);
    }
    if ("answers" in input && input.answers !== undefined) {
      input.answers = parsePracticeAnswerMap(input.answers);
    }
    return json(await updateTimedPractice(user.id, problemId, input));
  } catch (error) {
    if (error instanceof TimedPracticeUnavailable || error instanceof ListeningLearnerUnavailableError) return json({ error: "Lượt làm không khả dụng. Hãy tải lại bài luyện." }, 404);
    if (error instanceof PracticeSubmissionInputError || error instanceof z.ZodError || error instanceof SyntaxError) return json({ error: "Dữ liệu bài làm không hợp lệ." }, 400);
    console.error("TIMED_PRACTICE_REQUEST_FAILED", { errorClass: classifySafeError(error) });
    return json({ error: "Chưa thể kiểm tra lượt làm. Hãy thử lại." }, 503);
  }
}
