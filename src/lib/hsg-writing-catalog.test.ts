import { expect, it } from "vitest";
import { hsgWritingPrompts } from "./hsg-writing-catalog";
import { getWritingPromptBySlug, toPublicWritingPrompt } from "./writing-prompts";

it("ships two tasks per level and genre and retains lookup for historical slugs", () => {
  expect(new Set(hsgWritingPrompts.map(prompt => prompt.slug)).size).toBe(16);
  for (const level of ["THCS", "THPT"]) {
    for (const format of ["paragraph", "essay", "letter", "summary"]) {
      expect(hsgWritingPrompts.filter(prompt => prompt.level === level && prompt.writingFormat === format)).toHaveLength(2);
    }
  }
  expect(getWritingPromptBySlug("machines-at-home")?.slug).toBe("machines-at-home");
});

it("sends source material and prescribed length to the learner without barem anchors", () => {
  const prompt = hsgWritingPrompts.find(prompt => prompt.source?.kind === "data")!;
  const visible = toPublicWritingPrompt(prompt);
  expect(visible.source?.kind).toBe("data");
  expect(visible.targetWordCount).toBe("150–200 từ");
  expect(visible).not.toHaveProperty("rubric");
});
