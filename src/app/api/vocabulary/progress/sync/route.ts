import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";
import { readBoundedPracticeRequestBody } from "@/lib/security/submission-input";
import { vocabularyProgressJson, withVocabularyProgressUser } from "@/lib/vocabulary/progress-api";
import { InvalidVocabularyProgress, syncUserVocabularyProgress, VocabularyProgressThrottled } from "@/lib/vocabulary/progress-service";
import { parseVocabularySyncPayload } from "@/lib/vocabulary/sync";

export function POST(request: Request) {
  return withVocabularyProgressUser(request, async (userId) => {
    if (!(await validateRequestOrigin()).valid) {
      return vocabularyProgressJson({ error: getOriginErrorMessage() }, 403);
    }
    let payload: unknown;
    try {
      payload = JSON.parse(await readBoundedPracticeRequestBody(request, 96 * 1024));
    } catch {
      return vocabularyProgressJson({ error: "Dữ liệu tiến độ từ vựng không hợp lệ." }, 400);
    }
    const entries = parseVocabularySyncPayload(payload);
    if (!entries) return vocabularyProgressJson({ error: "Dữ liệu tiến độ từ vựng không hợp lệ." }, 400);
    try {
      return vocabularyProgressJson(await syncUserVocabularyProgress(userId, entries));
    } catch (error) {
      if (error instanceof InvalidVocabularyProgress) {
        return vocabularyProgressJson({ error: "Dữ liệu tiến độ từ vựng không hợp lệ." }, 400);
      }
      if (error instanceof VocabularyProgressThrottled) {
        return vocabularyProgressJson({ error: "Bạn đồng bộ quá nhanh. Vui lòng thử lại sau." }, 429);
      }
      throw error;
    }
  });
}
