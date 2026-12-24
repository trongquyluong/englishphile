import "server-only";

import { prisma } from "@/lib/prisma";
import { vocabularyCatalog } from "@/lib/vocabulary/catalog.server";
import pronunciation from "@/lib/vocabulary/pronunciation-us.json";
import { buildUpgradeVocabularyIndex, matchUpgradeVocab, writingSuggestions, type WritingUpgrades } from "./match-upgrade-vocab";

const index = buildUpgradeVocabularyIndex(vocabularyCatalog, pronunciation);

export async function getWritingUpgrades(userId: string, feedback: Parameters<typeof writingSuggestions>[0]): Promise<WritingUpgrades> {
  const used = new Set<string>();
  const suggestions = writingSuggestions(feedback).flatMap(text => {
    const items = matchUpgradeVocab(text, index).filter(item => {
      if (used.has(item.id)) return false;
      used.add(item.id);
      return true;
    });
    return items.length || text.split(/\s+/).length >= 8 ? [{ text, items }] : [];
  });
  const saved = used.size ? await prisma.userVocabularyProgress.findMany({
    where: { userId, itemId: { in: [...used] } }, select: { itemId: true },
  }).catch(() => []) : [];
  return { suggestions, savedIds: saved.map(row => row.itemId) };
}
