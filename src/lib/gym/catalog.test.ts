import { describe, expect, it } from "vitest";
import { catalogSelection, catalogTopicIssue, classifyProblem, filterCatalog, formatPracticeScore, sortCatalog, type CatalogRow } from "./catalog";

const base: CatalogRow = { id: "p1", title: "Pond", href: "/problems/pond", formats: ["tfng"], search: "Pond and plants" };

describe("Gym catalog selection", () => {
  it("uses OR within groups and AND between groups, leaving older rows in the full bank", () => {
    const rows: CatalogRow[] = [
      { ...base, level: "THCS", difficulty: "easy" },
      { ...base, id: "p2", level: "THPT", difficulty: "hard", formats: ["mixed", "tfng", "mcq"] },
      { ...base, id: "p3", level: "THCS", difficulty: "hard", formats: ["mcq"] },
      { ...base, id: "p4" },
    ];
    expect(filterCatalog(rows, catalogSelection({ level: ["THCS", "THPT"], format: ["tfng", "gap"], difficulty: "hard" })).map(row => row.id))
      .toEqual(["p2"]);
    expect(filterCatalog(rows, catalogSelection({ level: "nonsense", difficulty: "constructor", format: "__proto__", page: "-5" })))
      .toEqual(rows);
  });

  it("distinguishes true/false, not given, and actual mixed sets", () => {
    const choices = (texts: string[]) => ({ type: "READING_MCQ" as const, options: texts.map(text => ({ text })) });
    expect(classifyProblem("READING", [choices(["True", "False"]), choices(["True", "False", "Not Given"])], ["THCS"]).formats)
      .toEqual(["mixed", "tf", "tfng"]);
    expect(classifyProblem("READING", [choices(["True", "False"]), choices(["True", "False"])], []).formats)
      .toEqual(["tf"]);
    expect(classifyProblem("READING", [choices(["London", "Bristol", "Cardiff"])], []).level).toBeUndefined();
  });

  it("keeps a real zero, keeps the submitted denominator, and validates incompatible tags", () => {
    expect(formatPracticeScore(0, 10)).toBe("0/10");
    expect(formatPracticeScore(7, 8)).toBe("7/8");
    expect(formatPracticeScore(null, 10)).toBeUndefined();
    expect(catalogTopicIssue(["THCS", "thcs"])).toBeUndefined();
    expect(catalogTopicIssue(["THCS", "THPT"])).toMatch(/một cấp học/);
    expect(catalogTopicIssue(["Dễ", "Khó"])).toMatch(/một độ khó/);
  });

  it("prioritizes authored Reading formats and sorts numeric identities within school level", () => {
    const metadata = { readingFormat: "WORD_BANK" };
    expect(classifyProblem("READING", [
      { type: "READING_MCQ", metadata, options: [{ text: "True" }, { text: "False" }] },
      { type: "OPEN_CLOZE" },
    ], ["THCS"]).formats).toEqual(["mixed", "wordBank", "openCloze"]);
    const rows: CatalogRow[] = [
      { ...base, id: "one", level: "THPT", number: 1 },
      { ...base, id: "ten", level: "THCS", number: 10 },
      { ...base, id: "two", level: "THCS", number: 2 },
    ];
    expect(sortCatalog(rows).map(row => row.id)).toEqual(["two", "ten", "one"]);
  });
});
