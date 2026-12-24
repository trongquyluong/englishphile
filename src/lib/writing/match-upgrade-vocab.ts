import { vocabularyPronunciationForTerm } from "@/lib/vocabulary/lookup";
import { isVocabularyItemId, meaningLanguage, vocabularyMeaning, type StudyItem } from "@/lib/vocabulary/model";

export type UpgradeVocabulary = { id: string; term: string; meaningVi: string | null; ipa: string | null };
export type WritingSuggestion = { text: string; items: UpgradeVocabulary[] };
export type WritingUpgrades = { suggestions: WritingSuggestion[]; savedIds: string[] };

type UpgradeFeedback = {
  annotations?: readonly { kind: string; revision: string | null }[];
  detailedFeedback?: readonly { suggestedRevision: string }[];
  suggestedRewrite?: { thesis?: string; paragraph?: string };
};

function words(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/’/g, "'").match(/[a-z]+(?:'[a-z]+)*/g) ?? [];
}

export function buildUpgradeVocabularyIndex(catalog: readonly StudyItem[], pronunciations: Readonly<Record<string, string>>) {
  const index = new Map<string, UpgradeVocabulary>();
  for (const item of catalog) {
    if ((item.level !== "C1" && item.level !== "C2") || !isVocabularyItemId(item.id)) continue;
    const key = words(item.term).join(" ");
    if (!key) continue;
    const meaningVi = meaningLanguage(item) === "vi" ? vocabularyMeaning(item).trim() || null : null;
    if (!index.has(key) || (!index.get(key)?.meaningVi && meaningVi)) {
      index.set(key, { id: item.id, term: item.term, meaningVi, ipa: vocabularyPronunciationForTerm(pronunciations, item.term) });
    }
  }
  return index;
}

export function writingSuggestions(feedback: UpgradeFeedback) {
  const suggestions = [
    ...(feedback.annotations ?? []).filter(({ kind }) => kind === "improve" || kind === "improvement").map(({ revision }) => revision),
    ...(feedback.detailedFeedback ?? []).map(({ suggestedRevision }) => suggestedRevision),
    feedback.suggestedRewrite?.thesis, feedback.suggestedRewrite?.paragraph,
  ].flatMap(item => item?.trim() ? [item.trim()] : []);
  return [...new Set(suggestions)].slice(0, 12);
}

export function matchUpgradeVocab(text: string, index: ReadonlyMap<string, UpgradeVocabulary>): UpgradeVocabulary[] {
  const parts = words(text.slice(0, 4_000));
  const exact = index.get(parts.join(" "));
  if (exact) return [exact];
  const matches = new Map<string, UpgradeVocabulary>();
  const occupied = new Set<number>();
  for (let width = Math.min(8, parts.length); width >= 1 && matches.size < 3; width--) {
    for (let start = 0; start <= parts.length - width && matches.size < 3; start++) {
      const phrase = parts.slice(start, start + width);
      if (phrase.some((_, offset) => occupied.has(start + offset))) continue;
      const match = index.get(phrase.join(" "));
      if (!match) continue;
      matches.set(match.id, match);
      phrase.forEach((_, offset) => occupied.add(start + offset));
    }
  }
  return [...matches.values()];
}
