import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { studyVocabulary } from "@/lib/vocabulary/content";
import { countLevelledItems, lexiconSize } from "@/lib/vocabulary/lexicon";
import { buildSession, isLevel, matchesAnswer, normalizeAnswer, sessionSize, vocabularyKinds, vocabularyLevels, type Mode, type StudyItem } from "@/lib/vocabulary/model";

function readBank(name: string) {
  return JSON.parse(readFileSync(`public/vocabulary/${name}-v2.json`, "utf-8")) as {
    attribution: { source: string; license: string };
    items: StudyItem[];
  };
}

const levelled = readBank("levelled");
const reference = readBank("reference");

describe("expanded vocabulary", () => {
  it("includes licensed sources, distinct senses and stable progress keys", () => {
    expect(levelled.attribution.license).toContain("creativecommons.org/licenses/by/4.0");
    expect(reference.attribution.license).toContain("Copyright 2006 by Princeton University");
    expect(levelled.items.every((item) => isLevel(item.level) && item.source === "englishcue")).toBe(true);
    expect(reference.items.every((item) => item.level === null && item.source === "wordnet")).toBe(true);
    const bank = [...studyVocabulary, ...levelled.items, ...reference.items];
    expect(bank).toHaveLength(lexiconSize);
    expect(new Set(bank.map((item) => [normalizeAnswer(item.term), normalizeAnswer(item.meaning)].join("\0"))).size).toBe(bank.length);
    expect(new Set(bank.map((item) => item.id)).size).toBe(bank.length);
    expect(bank.every((item) => /^[a-z][a-z0-9-]{2,80}$/.test(item.id) && item.meaning.trim().length > 0)).toBe(true);
    for (const item of studyVocabulary) {
      expect(item.gaps?.[0].sentence.split("___")).toHaveLength(2);
      expect(item.gaps?.[1].sentence.split("___")).toHaveLength(2);
      expect(item.gaps?.[0].sentence).not.toEqual(item.gaps?.[1].sentence);
      for (const gap of item.gaps ?? []) expect(matchesAnswer(gap.answers[0], gap.answers)).toBe(true);
    }
  });

  it("retains the progress ID for a promoted reference sense and keeps other senses separate", () => {
    expect(studyVocabulary.find(({ id }) => id === "lex-wordnet-clear-up-41a54d177c")).toMatchObject({
      level: "B2", source: "wordnet", meaningLanguage: "vi",
    });
    expect(reference.items.some(({ id }) => id === "lex-wordnet-clear-up-41a54d177c")).toBe(false);
    expect(studyVocabulary.filter(({ term }) => term === "catch on")).toHaveLength(2);
  });

  it("offers ten terms in each level and category", () => {
    for (const level of vocabularyLevels) {
      for (const kind of vocabularyKinds) {
        const deck = [...studyVocabulary, ...levelled.items].filter((item) => item.level === level && item.kind === kind);
        const imported = levelled.items.filter((item) => item.level === level && item.kind === kind).length;
        expect(countLevelledItems(level, kind)).toBe(imported);
        const session = buildSession(deck, {}, "flashcards", 0);
        expect(session.map((step) => step.item.id)).toHaveLength(sessionSize);
      }
    }
  });

  it("uses only the chosen terms in each mode", () => {
    const chosen = [studyVocabulary[0], levelled.items[0], reference.items[0]];
    for (const mode of ["review", "flashcards", "recall", "match"] satisfies Mode[]) {
      const steps = buildSession(chosen, {}, mode, 0);
      expect(new Set(steps.map((step) => step.item.id))).toEqual(new Set(chosen.map((item) => item.id)));
    }
  });
});
