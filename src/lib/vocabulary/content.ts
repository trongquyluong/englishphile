import rawContent from "@/lib/vocabulary/content.json";
import expansion from "@/lib/vocabulary/expansion.json";
import type { StudyItem, VocabularyItem } from "@/lib/vocabulary/model";

export const vocabulary = rawContent as VocabularyItem[];
export const studyVocabulary: readonly StudyItem[] = [...vocabulary, ...(expansion as StudyItem[])];
