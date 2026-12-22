import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { practiceRetirementKind } from "./practice-retirement";

const published = { contentStatus: "PUBLISHED" };
const reading = {
  slug: "unrelated-reading-source", contentStatus: "PUBLISHED", skillType: "READING", questionType: "READING_MCQ",
  questions: Array.from({ length: 4 }, () => published),
};

describe("independent practice retirement", () => {
  it("counts published questions across sources and ignores unpublished rows", () => {
    expect(practiceRetirementKind({ ...reading, questions: [...reading.questions, { contentStatus: "DRAFT" }] })).toBe("READING_FOUR");
    expect(practiceRetirementKind({ ...reading, questions: [...reading.questions, published] })).toBeNull();
    expect(practiceRetirementKind({ ...reading, contentStatus: "ARCHIVED" })).toBeNull();
  });

  it("only selects Writing slugs included in the inventory or editorial decisions", () => {
    const writing = { ...reading, skillType: "WRITING", questionType: "WRITING_PROMPT" };
    expect(practiceRetirementKind({ ...writing, slug: "xl001-writing-c2-21" })).toBe("WRITING_XL001");
    expect(practiceRetirementKind({ ...writing, slug: "xl001-writing-c2-22" })).toBeNull();
    expect(practiceRetirementKind({ ...writing, slug: "writing-pack-001-writing-prompts-set-01" })).toBe("WRITING_EDITORIAL");
  });
});

it("checks the Reading manifest, ordered keys, explanations and distinct answer sequences", () => {
  const folder = resolve("content-packs/hsg-reading-001");
  const manifest = JSON.parse(readFileSync(resolve(folder, "manifest.json"), "utf8"));
  const sequences = new Set<string>();
  let questions = 0;
  for (const { file, sha256 } of manifest.files) {
    const fileContent = readFileSync(resolve(folder, file), "utf8");
    expect(createHash("sha256").update(fileContent).digest("hex")).toBe(sha256);
    for (const problem of JSON.parse(fileContent).problems) {
      const sequence = problem.questions.map((question: { options: { id: string }[]; answer: { correctOptionId: string }; explanation: string }) => {
        expect(question.options.map(option => option.id)).toEqual(["A", "B", "C", "D"]);
        expect(question.options.some(option => option.id === question.answer.correctOptionId)).toBe(true);
        expect(question.explanation).toMatch(/Đoạn/);
        questions++;
        return question.answer.correctOptionId;
      }).join("");
      expect(sequences.has(sequence)).toBe(false);
      sequences.add(sequence);
    }
  }
  expect(sequences.size).toBe(12);
  expect(questions).toBe(91);
});
