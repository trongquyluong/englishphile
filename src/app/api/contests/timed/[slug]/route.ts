import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { ContestAttemptUnavailable, ContestSnapshotUnavailable, contestDraftFields, findContestByIdOrSlug, submitContestAttempt } from "@/lib/contests";
import { hasTimedMock } from "@/lib/timed-mock/feature";
import { readBoundedPracticeRequestBody } from "@/lib/security/submission-input";
import { getContestAttemptAccess } from "@/lib/security/access-grant";
import { validateRequestOrigin } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";

const fields = z.record(z.string().regex(/^(?:answer|sectionAnswer):[\w-]{1,128}:[\w-]{1,128}$/), z.string().max(16_000));
const options = { revision: z.int().nonnegative(), version: z.string().regex(/^[a-f0-9]{64}$/), fields };
const input = z.strictObject({
  attempt: z.string().min(1).max(128),
  command: z.discriminatedUnion("operation", [
    z.strictObject({ operation: z.literal("read") }),
    z.strictObject({ operation: z.literal("save"), ...options }),
    z.strictObject({ operation: z.literal("submit"), ...options }),
  ]),
});

function json(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!(await validateRequestOrigin()).valid) return json({ error: "Yêu cầu không hợp lệ." }, 403);
  const user = await getCurrentUser();
  if (!user) return json({ error: "Phiên đăng nhập đã hết hạn." }, 401);
  const { slug } = await params;
  if (!slug || slug.length > 160) return json({ error: "Contest không khả dụng." }, 404);
  let body: z.infer<typeof input>;
  try {
    body = input.parse(JSON.parse(await readBoundedPracticeRequestBody(request)));
  } catch {
    return json({ error: "Dữ liệu bài làm không hợp lệ." }, 400);
  }

  try {
    const contest = await findContestByIdOrSlug(slug);
    if (!contest || hasTimedMock(contest)) return json({ error: "Contest không khả dụng." }, 404);
    if (body.command.operation === "submit") {
      const limit = await checkConfiguredRateLimit(RATE_LIMITS.CONTEST_SUBMIT(contest.id, user.id));
      if (limit.status !== "allowed") return json({ error: "Chưa thể xác nhận lượt làm. Hãy thử lại." }, limit.status === "rate-limited" ? 429 : 503);
    }
    const row = await submitContestAttempt(contest, body.attempt, user.id, {}, {}, body.command, await getContestAttemptAccess(user));
    if (row.status === "CONTENT_CHANGED") return json({ code: "CONTENT_CHANGED" }, 409);
    if (!row.deadline) return json({ error: "Lượt làm không khả dụng." }, 404);
    if (row.status !== "IN_PROGRESS") return json({ submitted: true });
    if (body.command.operation !== "read" && body.command.version !== row.questionVersion) {
      return json({ error: "Nội dung đề đã thay đổi. Hãy tải lại để kiểm tra lượt làm." }, 409);
    }
    return json({ revision: row.draftRevision, fields: contestDraftFields(row.draftFields) });
  } catch (error) {
    if (error instanceof ContestSnapshotUnavailable) return json({ error: error.message }, 409);
    if (error instanceof ContestAttemptUnavailable) {
      return json({ error: "Lượt làm không khả dụng." }, 404);
    }
    return json({ error: "Chưa thể xác nhận lượt làm. Hãy thử lại." }, 503);
  }
}
