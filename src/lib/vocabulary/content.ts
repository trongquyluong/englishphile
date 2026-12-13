import rawContent from "@/lib/vocabulary/content.json";
import expansion from "@/lib/vocabulary/expansion.json";
import lexico from "@/lib/vocabulary/lexico.json";
import type { StudyItem, VocabularyItem } from "@/lib/vocabulary/model";

export const vocabulary = rawContent as VocabularyItem[];
const lexicoVocabulary = lexico as StudyItem[];
const lexicoIds = new Set(lexicoVocabulary.map(({ id }) => id));
export const studyVocabulary: readonly StudyItem[] = [
  ...lexicoVocabulary,
  ...[...vocabulary, ...(expansion as StudyItem[])].filter(({ id }) => !lexicoIds.has(id)),
];
