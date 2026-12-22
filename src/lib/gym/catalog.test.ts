import { describe, expect, it } from "vitest";
import { catalogHref, catalogSelection, catalogTopicIssue, classifyProblem, formatPracticeScore, legacyGymCatalogHref, lexicoDisplayTitle, matchCatalogFilters } from "./catalog";
import { isTimedPractice } from "@/lib/problems/timed-practice";

describe("Gym catalog selection", () => {
  it("admits exactly one valid level and ignores the old search and invalid filters", () => {
    const filters = catalogSelection({ level: ["THCS", "THPT"], difficulty: ["hard", "constructor", "hard"], format: "__proto__", page: "-5", q: "old" });
    expect(filters).toEqual({ level: undefined, difficulty: ["hard"], format: [], genre: [], page: 1 });
    expect(catalogSelection({ level: ["THCS", "THCS"] }).level).toBeUndefined();
    expect(catalogSelection({ level: "THCS" }).level).toBe("THCS");
  });

  it("uses OR within groups and AND across difficulty, format and Listening genre", () => {
    const filters = catalogSelection({ difficulty: ["easy", "hard"], format: ["gap", "tfng"], genre: ["ielts"] }, true);
    const row = { difficulty: "hard", formats: ["mixed", "tfng"], genres: ["ielts"] } as const;
    expect(matchCatalogFilters({ ...row, formats: [...row.formats], genres: [...row.genres] }, filters)).toBe(true);
    expect(matchCatalogFilters({ ...row, formats: ["gap"], genres: ["authentic"] }, filters)).toBe(false);
    expect(matchCatalogFilters({ ...row, formats: ["mcq"], genres: ["ielts"] }, filters)).toBe(false);
    expect(matchCatalogFilters({ difficulty: "medium", formats: ["gap"], genres: ["ielts"] }, filters)).toBe(false);
    expect(catalogSelection({ genre: "ielts" }).genre).toEqual([]);
  });

  it("keeps repeated filters and the page on shareable URLs", () => {
    const params = { level: "THPT", difficulty: ["easy", "hard"], format: "mcq", genre: "ielts", page: "2" };
    expect(catalogHref("/gym/listening", catalogSelection(params, true))).toBe("/gym/listening?level=THPT&difficulty=easy&difficulty=hard&format=mcq&genre=ielts&page=2");
  });

  it("maps ordinary legacy views while preserving separate legacy workflows", () => {
    expect(legacyGymCatalogHref({ mode: "reading" }, false)).toBe("/gym/reading");
    expect(legacyGymCatalogHref({ mode: "listening" }, false)).toBeUndefined();
    expect(legacyGymCatalogHref({ skill: "WRITING" }, true)).toBe("/gym/writing");
    expect(legacyGymCatalogHref({ mode: "use-of-english", level: "THCS" }, true)).toBe("/gym/use-of-english?level=THCS");
    for (const extra of [{ includeDrafts: "1" }, { readingPool: "hsg" }, { difficulty: "B2" }, { personalized: "level" }, { q: "river" }]) {
      expect(legacyGymCatalogHref({ mode: "reading", ...extra }, true)).toBeUndefined();
    }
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

  it("prioritizes authored Reading formats", () => {
    const metadata = { readingFormat: "WORD_BANK" };
    expect(classifyProblem("READING", [
      { type: "READING_MCQ", metadata, options: [{ text: "True" }, { text: "False" }] },
      { type: "OPEN_CLOZE" },
    ], ["THCS"]).formats).toEqual(["mixed", "wordBank", "openCloze"]);
  });

  it("names Lexico problems by their published formats and stored Gym number", () => {
    const problem = { title: "[THCS] LEXICO 2", gymNumber: 2, skillType: "PHRASAL_VERBS" } as const;
    const formats = classifyProblem(problem.skillType, [{ type: "MCQ" }], ["THCS"], "same-slug", "GUIDED_CLOZE").formats;
    expect(lexicoDisplayTitle(problem, formats)).toBe("MCQ 2");
    expect(lexicoDisplayTitle({ ...problem, gymNumber: null }, formats)).toBe(problem.title);
    expect(lexicoDisplayTitle({ ...problem, skillType: "READING" }, formats)).toBe(problem.title);
    expect(lexicoDisplayTitle(problem, classifyProblem(problem.skillType, [], [], undefined, "GUIDED_CLOZE").formats)).toBe("GUIDED CLOZE 2");
    const mixed = classifyProblem(problem.skillType, [{ type: "OPEN_CLOZE" }, { type: "WORD_FORMATION" }], ["THPT"]);
    expect(mixed.formats).toEqual(["mixed", "openCloze", "wordForm"]);
    expect(lexicoDisplayTitle(problem, mixed.formats)).toBe("MIXED 2");
  });

  it("uses the stored duration for timed Lexico, Reading and Listening only when valid", () => {
    for (const skill of ["READING", "LISTENING", "GUIDED_CLOZE", "OPEN_CLOZE", "MULTIPLE_CHOICE", "WORD_FORMATION", "SENTENCE_TRANSFORMATION"] as const) {
      expect(isTimedPractice(skill, 15)).toBe(true);
      for (const invalid of [null, undefined, 0, -1, NaN, Infinity]) expect(isTimedPractice(skill, invalid)).toBe(false);
    }
    expect(isTimedPractice("WRITING", 15)).toBe(false);
  });
});
