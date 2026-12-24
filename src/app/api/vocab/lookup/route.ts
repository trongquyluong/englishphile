import { getCurrentUser } from "@/lib/auth/session";
import { lookupVocabulary } from "@/lib/vocabulary/lookup.server";
import { vocabularyProgressJson } from "@/lib/vocabulary/progress-api";
import { vocabularyItemIsTracked } from "@/lib/vocabulary/progress-service";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  const item = lookupVocabulary(query);
  if (!item) return vocabularyProgressJson({ matched: false });
  try {
    const user = await getCurrentUser();
    const inUserSrs = user ? await vocabularyItemIsTracked(user.id, item.id) : false;
    return vocabularyProgressJson({ matched: true, item, inUserSrs });
  } catch {
    return vocabularyProgressJson({ error: "Chưa tra được từ. Vui lòng thử lại." }, 503);
  }
}
