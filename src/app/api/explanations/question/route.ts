import { getCurrentUser } from "@/lib/auth/session";
import { getQuestionExplanation } from "@/lib/explanations/cache.server";
import { explanationRequest } from "@/lib/explanations/contracts";
import { resolveExplanation } from "@/lib/explanations/resolve.server";
import { permitsDrillExplanation } from "@/lib/mistakes/drill-token.server";
import { readBoundedJson } from "@/lib/security/request-body";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

export const maxDuration = 120;

function respond(body: object, status: number, retryAfter?: number) {
  const headers = new Headers({ "Cache-Control": "private, no-store" });
  if (retryAfter) headers.set("Retry-After", String(retryAfter));
  return Response.json(body, { status, headers });
}

export async function POST(request: Request) {
  if (!(await validateRequestOrigin()).valid) return respond({ error: getOriginErrorMessage() }, 403);
  const input = explanationRequest.safeParse(await readBoundedJson(request, 2300).catch(() => null));
  if (!input.success) return respond({ error: "Yêu cầu giải thích chưa đúng định dạng." }, 400);

  try {
    const guest = input.data.access.kind === "guest";
    const userId = guest ? undefined : (await getCurrentUser())?.id;
    if (!guest && !userId) return respond({ code: "login", error: "Hãy đăng nhập để xem giải thích AI." }, 401);
    const content = await resolveExplanation(input.data, userId);
    if (!content) return respond({ error: "Chưa thể xem giải thích cho câu hỏi trong lượt nộp này." }, 404);

    const { access, questionId } = input.data;
    const cacheOnly = access.kind === "mistake" && !access.receipt;
    if (access.kind === "mistake" && access.receipt &&
        (!userId || !permitsDrillExplanation(userId, access.receipt, questionId, content.contentHash))) {
      return respond({ error: "Lượt ôn này đã hết hạn hoặc câu hỏi vừa thay đổi." }, 404);
    }
    const result = await getQuestionExplanation(content, cacheOnly ? undefined : userId);
    switch (result.status) {
      case "ok": return respond({ cached: result.cached, explanation: result.explanation }, 200);
      case "login": return cacheOnly
        ? respond({ error: "Câu này chưa có giải thích AI đã lưu. Bạn có thể tạo lời giải sau khi nộp lượt ôn." }, 404)
        : respond({ code: "login", error: "Hãy đăng nhập và nộp bài để tạo giải thích AI cho câu này." }, 401);
      case "limited": return respond({ error: "Bạn đã dùng 20 lượt tạo giải thích AI hôm nay. Hãy quay lại vào ngày mai." }, 429, result.retryAfter);
      case "busy": return respond({ error: "Câu này đang được giải thích. Hãy thử lại sau vài giây." }, 409, 3);
      case "unavailable": return respond({ error: "Chưa thể tạo giải thích AI. Hãy thử lại sau." }, 503);
    }
  } catch {
    return respond({ error: "Chưa thể tải giải thích AI. Hãy thử lại sau." }, 503);
  }
}
