import levelledCounts from "@/lib/vocabulary/levelled-counts.json";
import lexiconInventory from "@/lib/vocabulary/inventory.json";
import type { KindFilter, Level, StudyItem } from "@/lib/vocabulary/model";

type Bank = "levelled" | "reference";

export const lexiconSize = lexiconInventory.total;
export function countLevelledItems(level: Level, kind: KindFilter) {
  const counts = levelledCounts[level];
  return kind === "all" ? Object.values(counts).reduce((total, count) => total + count, 0) : counts[kind];
}

const requests: Partial<Record<Bank, Promise<StudyItem[]>>> = {};
let pronunciations: Promise<Readonly<Record<string, string>>> | undefined;

export function loadVocabularyPronunciations(): Promise<Readonly<Record<string, string>>> {
  pronunciations ??= fetch("/vocabulary/pronunciation-us.json")
    .then(async (response) => {
      if (!response.ok) throw new Error("Vocabulary pronunciation download failed");
      return await response.json() as Readonly<Record<string, string>>;
    })
    .catch((error: unknown) => {
      pronunciations = undefined;
      throw error;
    });
  return pronunciations;
}

export function loadLexicon(bank: Bank): Promise<StudyItem[]> {
  if (!requests[bank]) {
    requests[bank] = fetch(`/vocabulary/${bank}-v2.json`)
      .then(async (response) => {
        if (!response.ok) throw new Error("Vocabulary download failed");
        const payload = await response.json() as { items?: unknown } | null;
        if (!Array.isArray(payload?.items)) throw new Error("Invalid vocabulary bank");
        return payload.items as StudyItem[];
      })
      .catch((error: unknown) => {
        delete requests[bank];
        throw error;
      });
  }
  return requests[bank];
}
