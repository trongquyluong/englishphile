import { expect, it } from "vitest";
import { practiceDirections, readingPromptForPractice } from "./practice-copy";

it("removes the verified XL001 title suffix and preserves meaningful parentheses", () => {
  const slug = "xl001-reading-hsg-03";
  const title = "Reading HSG — The contribution that escapes a register";
  const stem = "What does the author imply (paragraph 3)?";
  expect(readingPromptForPractice(slug, title, stem + " (The contribution that escapes a register)")).toBe(stem);
  expect(readingPromptForPractice(slug, title, stem)).toBe(stem);
  expect(readingPromptForPractice("other-reading", title, stem + " (The contribution that escapes a register)"))
    .toContain("(The contribution that escapes a register)");
});

it("keeps the word restriction once when a shared direction is repeated", () => {
  const generic = "Đọc đoạn văn và chọn đáp án được bằng chứng trong bài hỗ trợ tốt nhất.";
  const restriction = "Mỗi đáp án dùng tối đa hai từ.";
  expect(practiceDirections({
    statement: generic + " " + restriction, instructions: restriction,
    questionType: "READING_MCQ", questions: [],
  })).toEqual([restriction]);
});
