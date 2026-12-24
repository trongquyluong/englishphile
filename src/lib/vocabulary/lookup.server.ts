import "server-only";
import { vocabularyCatalog } from "./catalog.server";
import { findVocabularyMatch, normalizeVocabularyQuery, vocabularyField, vocabularyPronunciationForTerm, type VocabularyLookupItem } from "./lookup";
import { isLevel, meaningLanguage, vocabularyMeaning, type StudyItem } from "./model";
import pronunciation from "./pronunciation-us.json";

const pronunciations: Readonly<Record<string, string>> = pronunciation;
const index = new Map<string, StudyItem>();
for (const item of vocabularyCatalog) {
  const normalized = normalizeVocabularyQuery(item.term);
  if (!normalized) continue;
  const existing = index.get(normalized);
  if (!existing || (meaningLanguage(existing) === "en" && meaningLanguage(item) === "vi")) {
    index.set(normalized, item);
  }
}

export function lookupVocabulary(raw: string): VocabularyLookupItem | undefined {
  const query = normalizeVocabularyQuery(raw);
  const item = query ? findVocabularyMatch(query, index) : undefined;
  if (!item) return;
  const partOfSpeech = vocabularyField(item.partOfSpeech);
  return {
    id: item.id,
    term: item.term,
    level: isLevel(item.level) ? item.level : null,
    pronunciation: vocabularyPronunciationForTerm(pronunciations, item.term),
    meaning: vocabularyField(vocabularyMeaning(item)) ?? "",
    meaningLanguage: meaningLanguage(item),
    ...(partOfSpeech ? { partOfSpeech } : {}),
  };
}
