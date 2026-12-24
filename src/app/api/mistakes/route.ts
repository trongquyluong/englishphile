import { readMistakeFilters } from "@/lib/mistakes/contracts";
import { mistakeResponse, withMistakeUser } from "@/lib/mistakes/http.server";
import { readNotebook } from "@/lib/mistakes/store.server";

export async function GET(request: Request) {
  return withMistakeUser(async userId => {
    const filters = readMistakeFilters(new URL(request.url).searchParams);
    return filters
      ? mistakeResponse(await readNotebook(userId, filters))
      : mistakeResponse({ error: "Bộ lọc Sổ lỗi sai không hợp lệ." }, 400);
  }, false, () => mistakeResponse({
    dueCount: 0, activeCount: 0, masteredCount: 0, filteredDueCount: 0, page: 1, hasNext: false, entries: [],
  }));
}
