import { describe, expect, it } from "vitest";
import { buildLegacyVocabularyRedirectTarget } from "@/lib/vocabulary/redirect";

describe("legacy /gym/vocabulary redirect", () => {
  it("redirects cleanly to /vocabulary without query string", () => {
    expect(buildLegacyVocabularyRedirectTarget({})).toBe("/vocabulary");
  });

  it("preserves level, kind, and repeated query parameters", () => {
    expect(buildLegacyVocabularyRedirectTarget({ level: "C1", kind: "phrasal" })).toBe(
      "/vocabulary?level=C1&kind=phrasal",
    );
    expect(buildLegacyVocabularyRedirectTarget({ level: "B2", tag: ["a", "b"] })).toBe(
      "/vocabulary?level=B2&tag=a&tag=b",
    );
  });
});
