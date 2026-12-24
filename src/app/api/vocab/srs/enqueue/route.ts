import { getOriginErrorMessage, validateRequestOrigin } from "@/lib/security/request-origin";
import { readBoundedPracticeRequestBody } from "@/lib/security/submission-input";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { isVocabularyItemId } from "@/lib/vocabulary/model";
import { vocabularyProgressJson, withVocabularyProgressUser } from "@/lib/vocabulary/progress-api";
import { enqueueVocabularyItem, InvalidVocabularyProgress } from "@/lib/vocabulary/progress-service";

export function POST(request: Request) {
  return withVocabularyProgressUser(request, async (userId) => {
    if (!(await validateRequestOrigin()).valid) {
      return vocabularyProgressJson({ error: getOriginErrorMessage() }, 403);
    }
    let body: unknown;
    try {
      body = JSON.parse(await readBoundedPracticeRequestBody(request, 1024));
    } catch {
      return vocabularyProgressJson({ error: "Mục từ vựng không hợp lệ." }, 400);
    }
    if (!body || typeof body !== "object" || !("vocabItemId" in body) || !isVocabularyItemId(body.vocabItemId)) {
      return vocabularyProgressJson({ error: "Mục từ vựng không hợp lệ." }, 400);
    }
    const limit = await checkConfiguredRateLimit(RATE_LIMITS.VOCABULARY_SYNC(userId));
    if (limit.status === "rate-limited") {
      return vocabularyProgressJson({ error: "Bạn lưu từ quá nhanh. Vui lòng thử lại sau." }, 429);
    }
    if (limit.status !== "allowed") throw new Error("Vocabulary rate limiter unavailable");
    try {
      return vocabularyProgressJson(await enqueueVocabularyItem(userId, body.vocabItemId));
    } catch (error) {
      if (error instanceof InvalidVocabularyProgress) {
        return vocabularyProgressJson({ error: "Mục từ vựng không hợp lệ." }, 400);
      }
      throw error;
    }
  });
}
