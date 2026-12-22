import { vocabularyProgressJson, withVocabularyProgressUser } from "@/lib/vocabulary/progress-api";
import { getUserVocabularySummary } from "@/lib/vocabulary/progress-service";

export function GET(request: Request) {
  return withVocabularyProgressUser(request, async (userId) =>
    vocabularyProgressJson(await getUserVocabularySummary(userId)),
  );
}
