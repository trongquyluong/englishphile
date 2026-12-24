import "server-only";

import { getCurrentUser } from "@/lib/auth/session";
import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";

export function mistakeResponse(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function withMistakeUser(operation: (userId: string) => Promise<Response>, write = false, guest?: () => Response) {
  try {
    if (write && !(await validateRequestOrigin()).valid) return mistakeResponse({ error: getOriginErrorMessage() }, 403);
    const user = await getCurrentUser();
    if (!user) return guest?.() ?? mistakeResponse({ error: "Hãy đăng nhập để sử dụng Sổ lỗi sai." }, 401);
    return await operation(user.id);
  } catch {
    return mistakeResponse({ error: "Chưa thể cập nhật Sổ lỗi sai. Hãy thử lại sau." }, 503);
  }
}
