import { drillFilters } from "@/lib/mistakes/contracts";
import { startMistakeDrill } from "@/lib/mistakes/drill.server";
import { mistakeResponse, withMistakeUser } from "@/lib/mistakes/http.server";
import { readBoundedJson } from "@/lib/security/request-body";

export async function POST(request: Request) {
  return withMistakeUser(async userId => {
    const filters = drillFilters.safeParse(await readBoundedJson(request, 1024).catch(() => null));
    return filters.success
      ? mistakeResponse(await startMistakeDrill(userId, filters.data))
      : mistakeResponse({ error: "Bộ lọc lượt ôn không hợp lệ." }, 400);
  }, true, () => mistakeResponse({ session: null, questions: [] }));
}
