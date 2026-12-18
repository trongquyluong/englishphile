import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { checkConfiguredRateLimit } from "@/lib/security/rate-limit";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";
import { readBoundedPracticeRequestBody } from "@/lib/security/submission-input";
import { recordDailyActivity } from "@/lib/streak/service";

const bodySchema = z.strictObject({ source: z.literal("vocabulary") });
const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
  if (!(await validateRequestOrigin()).valid) return fail(getOriginErrorMessage(), 403);

  try {
    const user = await getCurrentUser();
    if (!user) return fail("Hãy đăng nhập để ghi lại buổi học.", 401);

    const limit = await checkConfiguredRateLimit({
      action: "streak-vocabulary", subject: user.id, policy: { limit: 5, windowSeconds: 60 },
    });
    if (limit.status === "rate-limited") {
      return NextResponse.json({ error: "Bạn đã gửi nhiều buổi học liên tiếp. Hãy thử lại sau." }, {
        status: 429, headers: { ...headers, "Retry-After": String(limit.retryAfterSeconds) },
      });
    }
    if (limit.status === "infrastructure-error") return fail("Chưa thể ghi lại buổi học. Hãy thử lại sau.", 503);

    try {
      bodySchema.parse(JSON.parse(await readBoundedPracticeRequestBody(request)));
    } catch {
      return fail("Dữ liệu buổi học không hợp lệ.", 400);
    }
    await recordDailyActivity(user.id, "vocabulary");
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return fail("Chưa thể ghi lại buổi học. Hãy thử lại sau.", 503);
  }
}
