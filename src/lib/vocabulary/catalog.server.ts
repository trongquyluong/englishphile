import "server-only";
import { studyVocabulary } from "./content";

const catalog = new Set(studyVocabulary.map(({ id }) => id));
export const vocabularyCatalogIds = [...catalog];

export function isCatalogVocabularyId(id: string) {
  return catalog.has(id);
}
