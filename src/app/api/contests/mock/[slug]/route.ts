import { NextResponse } from "next/server";
import { z } from "zod";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";
import { getCurrentUser } from "@/lib/auth/session";
import { getTimedMockPersonalBestForState } from "@/lib/mastery/service";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit } from "@/lib/security/rate-limit";
import { changeMock, MockConflict, startMock } from "@/lib/timed-mock/service";
import { timedMockEnabled } from "@/lib/timed-mock/feature";
import { archiveSlug } from "@/lib/timed-mock/archive-registration";
import { gradeMockWriting } from "@/lib/timed-mock/grading";

export const maxDuration = 240;

const answer = z.union([
  z.string().max(500),
  z.object({ mistake: z.string().max(500), correction: z.string().max(500), line: z.string().max(3) }),
  z.object({ text: z.string().max(8000), choice: z.string().max(64) }),
]);
const attempt = z.string().min(1).max(80);
const requestSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("start") }),
  z.object({ operation: z.literal("read"), attempt }),
  z.object({ operation: z.literal("submit"), attempt }),
  z.object({ operation: z.literal("grade"), attempt }),
  z.object({ operation: z.literal("regrade"), attempt }),
  z.object({ operation: z.literal("save"), attempt, revision: z.number().int().nonnegative(),
    changes: z.record(z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/), answer).refine(value => Object.keys(value).length <= 100) }),
]);

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const options = { headers: { "Cache-Control": "no-store" } };
  const fail = (error: string, status: number) => NextResponse.json({ error }, { status, ...options });
  if (!timedMockEnabled() || !archiveSlug.test(slug)) return fail("Bài thi thử chưa khả dụng.", 404);
  if (!(await validateRequestOrigin()).valid) return fail(getOriginErrorMessage(), 403);
  const user = await getCurrentUser();
  if (!user) return fail("Hãy đăng nhập để làm bài thi thử.", 401);
  const admin = isContentAdminIdentity(user);
  if (!admin) {
    const limit = await checkConfiguredRateLimit({
      action: "timed-mock", subject: user.id, policy: { limit: 180, windowSeconds: 60 },
    });
    if (limit.status !== "allowed") return fail("Chưa thể kết nối phòng thi. Hãy thử lại.", limit.status === "rate-limited" ? 429 : 503);
  }

  const reader = request.body?.getReader();
  if (!reader) return fail("Dữ liệu bài thi không hợp lệ.", 400);
  const decoder = new TextDecoder();
  let bytes = 0;
  let raw = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > 96_000) {
      await reader.cancel();
      return fail("Dữ liệu lưu bài quá lớn.", 413);
    }
    raw += decoder.decode(chunk.value, { stream: true });
  }
  let input: z.infer<typeof requestSchema>;
  try {
    input = requestSchema.parse(JSON.parse(raw + decoder.decode()));
  } catch {
    return fail("Dữ liệu bài thi không hợp lệ.", 400);
  }
  if (input.operation === "regrade" && !admin) return fail("Chỉ quản trị viên có thể chấm lại bài đã có điểm.", 403);

  try {
    const state = input.operation === "start" ? await startMock(slug, user.id)
      : input.operation === "regrade" ? await gradeMockWriting(slug, input.attempt, user.id, true)
      : input.operation === "grade" ? await gradeMockWriting(slug, input.attempt, user.id)
      : await changeMock(slug, input.attempt, user.id, input);
    const personalBest = await getTimedMockPersonalBestForState(user.id, slug, state);
    return NextResponse.json({ state, ...(personalBest?.eligible ? { personalBest } : {}) }, options);
  } catch (error) {
    if (error instanceof MockConflict) return fail(error.message, error.status);
    return fail("Chưa thể xử lý bài thi. Hãy thử lại.", 503);
  }
}
