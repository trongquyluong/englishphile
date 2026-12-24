import "server-only";
import { vocabularyCatalog } from "./catalog.server";
import { findVocabularyMatch, normalizeVocabularyQuery, type VocabularyLookupItem } from "./lookup";
import { meaningLanguage, type StudyItem } from "./model";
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
  return {
    id: item.id,
    term: item.term,
    level: item.level,
    pronunciation: Object.hasOwn(pronunciations, item.term.toLowerCase()) ? pronunciations[item.term.toLowerCase()] : null,
    meaning: item.meaning,
    meaningLanguage: meaningLanguage(item),
  };
}
