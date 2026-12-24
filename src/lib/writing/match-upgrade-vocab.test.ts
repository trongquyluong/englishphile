import { describe, expect, it } from "vitest";
import type { StudyItem } from "@/lib/vocabulary/model";
import { buildUpgradeVocabularyIndex, matchUpgradeVocab, writingSuggestions } from "./match-upgrade-vocab";

function item(id: string, term: string, level: StudyItem["level"] = "C1"): StudyItem {
  return { id, term, level, kind: "collocation", topic: "Study", meaning: "Nghĩa thử nghiệm" };
}
const index = buildUpgradeVocabularyIndex([
  item("scrutinize", "scrutinize", "C2"), item("draw-a-distinction", "draw a distinction"),
  item("distinction", "distinction"), item("good-plan", "good plan", "B2"),
], { scrutinize: "/ˈskruːtənaɪz/" });

describe("Writing vocabulary upgrades", () => {
  it("returns the catalog identity, gloss and IPA for exact or normalized matches", () => {
    for (const text of ["scrutinize", " “ＳＣＲＵＴＩＮＩＺＥ!” "]) {
      expect(matchUpgradeVocab(text, index)).toEqual([
        { id: "scrutinize", term: "scrutinize", meaningVi: "Nghĩa thử nghiệm", ipa: "/ˈskruːtənaɪz/" },
      ]);
    }
  });

  it("prioritizes the longer contiguous phrase and skips lower levels and nonmatches", () => {
    expect(matchUpgradeVocab("We draw a distinction between these two ideas.", index).map(item => item.id)).toEqual(["draw-a-distinction"]);
    expect(matchUpgradeVocab("A good plan with an unknown zzzword.", index)).toEqual([]);
    expect(matchUpgradeVocab("prescrutinize", index)).toEqual([]);
  });

  it("reads upgrades and rewrites from both feedback formats without reading praise", () => {
    expect(writingSuggestions({
      annotations: [{ kind: "improve", revision: "draw a distinction" }, { kind: "praise", revision: "excluded" }],
      detailedFeedback: [{ suggestedRevision: "scrutinize" }],
      suggestedRewrite: { thesis: "Draw a distinction between two approaches." },
    })).toEqual(["draw a distinction", "scrutinize", "Draw a distinction between two approaches."]);
  });
});
