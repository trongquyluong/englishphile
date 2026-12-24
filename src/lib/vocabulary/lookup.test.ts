import { describe, expect, it, vi } from "vitest";
import { vocabularyCatalogIds } from "./catalog.server";
import { lookupVocabulary } from "./lookup.server";
import { findVocabularyMatch, normalizeVocabularyQuery } from "./lookup";

vi.mock("server-only", () => ({}));

describe("vocabulary lookup", () => {
  it("normalizes whitespace, capitalization and punctuation while limiting selection size", () => {
    expect(normalizeVocabularyQuery(" “ＰＵＴ\t up — with!” ")).toBe("put up with");
    expect(normalizeVocabularyQuery("...")).toBeNull();
    expect(normalizeVocabularyQuery("one two three four five")).toBeNull();
    expect(normalizeVocabularyQuery("x".repeat(61))).toBeNull();
  });

  it("chooses an exact phrase before suffix fallbacks and preserves surrounding words", () => {
    const index = new Map(Object.entries({
      "puts up with": "exact", "put up with": "phrase", study: "ies", run: "ing",
      hope: "ed", watch: "es", book: "s",
    }));
    expect(findVocabularyMatch("puts up with", index)).toBe("exact");
    expect(findVocabularyMatch("putting up with", index)).toBe("phrase");
    for (const [word, key] of [["studies", "ies"], ["running", "ing"], ["hoped", "ed"], ["watches", "es"], ["books", "s"]]) {
      expect(findVocabularyMatch(word, index)).toBe(key);
    }
    expect(findVocabularyMatch("nonexistent", index)).toBeUndefined();
  });

  it("looks up the published catalog with sourced definitions and exact IPA when available", () => {
    expect(vocabularyCatalogIds).toHaveLength(13_266);
    const item = lookupVocabulary(" adapt. ");
    expect(item).toMatchObject({ term: "adapt", meaningLanguage: "vi", pronunciation: expect.stringMatching(/^\//) });
    expect(lookupVocabulary("zyzzy-englishphile-404")).toBeUndefined();
  });

  it("returns the sourced Vietnamese gloss and American IPA for a backfilled headword", () => {
    expect(lookupVocabulary("preposition")).toMatchObject({
      term: "preposition",
      meaning: "giới từ",
      meaningLanguage: "vi",
      pronunciation: "/ˌpɹɛpəˈzɪʃən/",
    });
    expect(lookupVocabulary("pay through the nose")).toMatchObject({
      meaning: "phải trả một giá cắt cổ",
      meaningLanguage: "vi",
      pronunciation: "/ˌpeɪ θɹu ðə ˈnoʊz/",
    });
  });
});
