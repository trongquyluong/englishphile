import rawContent from "@/lib/vocabulary/content.json";
import destinationB1 from "@/lib/vocabulary/destination-b1.json";
import destinationB2 from "@/lib/vocabulary/destination-b2.json";
import destinationC1C2 from "@/lib/vocabulary/destination-c1c2.json";
import expansion from "@/lib/vocabulary/expansion.json";
import idiomsHsgThpt from "@/lib/vocabulary/idioms-hsg-thpt.json";
import lexico from "@/lib/vocabulary/lexico.json";
import phrasalVerbsGlossary from "@/lib/vocabulary/phrasal-verbs-glossary.json";
import type { StudyItem, VocabularyItem } from "@/lib/vocabulary/model";

export const vocabulary = rawContent as VocabularyItem[];
const lexicoVocabulary = lexico as StudyItem[];
const lexicoIds = new Set(lexicoVocabulary.map(({ id }) => id));
export const studyVocabulary: readonly StudyItem[] = [
  ...lexicoVocabulary,
  ...[
    ...vocabulary,
    ...(expansion as StudyItem[]),
    ...(idiomsHsgThpt as StudyItem[]),
    ...(phrasalVerbsGlossary as StudyItem[]),
    ...(destinationB1 as StudyItem[]),
    ...(destinationB2 as StudyItem[]),
    ...(destinationC1C2 as StudyItem[]),
  ].filter(({ id }) => !lexicoIds.has(id)),
];
