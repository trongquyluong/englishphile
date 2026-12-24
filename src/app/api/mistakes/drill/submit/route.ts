import { DrillConflict, gradeMistakeDrill, submitDrill } from "@/lib/mistakes/drill.server";
import { mistakeResponse, withMistakeUser } from "@/lib/mistakes/http.server";
import { readBoundedJson } from "@/lib/security/request-body";

export async function POST(request: Request) {
  return withMistakeUser(async userId => {
    const input = submitDrill.safeParse(await readBoundedJson(request, 32_768).catch(() => null));
    if (!input.success) return mistakeResponse({ error: "Câu trả lời chưa đúng định dạng." }, 400);
    try {
      return mistakeResponse(await gradeMistakeDrill(userId, input.data));
    } catch (error) {
      if (error instanceof DrillConflict) return mistakeResponse({ error: error.message }, 409);
      throw error;
    }
  }, true);
}
