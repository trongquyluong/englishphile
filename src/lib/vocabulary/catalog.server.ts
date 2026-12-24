import "server-only";
import levelled from "../../../public/vocabulary/levelled-v2.json";
import reference from "../../../public/vocabulary/reference-v2.json";
import { studyVocabulary } from "./content";
import type { StudyItem } from "./model";

export const vocabularyCatalog: readonly StudyItem[] = [...studyVocabulary, ...levelled.items, ...reference.items] as StudyItem[];
const catalog = new Set(vocabularyCatalog.map(({ id }) => id));
export const vocabularyCatalogIds = [...catalog];

export function isCatalogVocabularyId(id: string) {
  return catalog.has(id);
}
