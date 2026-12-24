import type { StudyItem } from "./model";

export type VocabularyLookupItem = Pick<StudyItem, "id" | "term" | "level" | "meaning"> & {
  pronunciation: string | null;
  meaningLanguage: "vi" | "en";
  partOfSpeech?: string;
};

export type VocabularyLookup =
  | { matched: false }
  | { matched: true; item: VocabularyLookupItem; inUserSrs: boolean };

const maxQueryLength = 60;

export function vocabularyField(value: string | null | undefined) {
  return value?.trim() || null;
}

export function vocabularyPronunciation(value: string | null | undefined) {
  const text = vocabularyField(value);
  return text?.replace(/[\s/,]/g, "") ? text : null;
}

export function vocabularyPronunciationForTerm(pronunciations: Readonly<Record<string, string>>, term: string) {
  const key = term.toLowerCase();
  return Object.hasOwn(pronunciations, key) ? vocabularyPronunciation(pronunciations[key]) : null;
}

export function normalizeVocabularyQuery(raw: string) {
  const text = raw.normalize("NFKC").trim().toLowerCase();
  if (text.length > maxQueryLength) return null;
  const words = text.match(/[\p{L}\p{M}\d]+(?:['’][\p{L}\p{M}\d]+)*/gu);
  if (!words?.length || words.length > 4 || !/\p{L}/u.test(text)) return null;
  return words.join(" ").replace(/[’']/g, "");
}

function lemmaCandidates(word: string): string[] {
  const doubled = (stem: string) => /([^aeiou])\1$/.test(stem) ? stem.slice(0, -1) : stem;
  if (word.length > 4 && word.endsWith("ies")) return [word.slice(0, -3) + "y", word.slice(0, -1)];
  if (word.length > 4 && word.endsWith("ing")) {
    const stem = word.slice(0, -3);
    return [doubled(stem), stem + "e", stem];
  }
  if (word.length > 3 && word.endsWith("ed")) {
    const stem = word.slice(0, -2);
    if (stem.endsWith("i")) return [stem.slice(0, -1) + "y", word.slice(0, -1), stem];
    return [doubled(stem), word.slice(0, -1), stem];
  }
  if (word.length > 3 && /(?:[sxz]|ch|sh|o)es$/.test(word)) return [word.slice(0, -2), word.slice(0, -1)];
  if (word.length > 2 && word.endsWith("s") && !word.endsWith("ss")) return [word.slice(0, -1)];
  return [];
}

export function findVocabularyMatch<T>(query: string, index: ReadonlyMap<string, T>) {
  const exact = index.get(query);
  if (exact !== undefined) return exact;
  const words = query.split(" ");
  for (const [position, word] of words.entries()) {
    for (const lemma of lemmaCandidates(word)) {
      const match = index.get(words.map((part, index) => index === position ? lemma : part).join(" "));
      if (match !== undefined) return match;
    }
  }
}
