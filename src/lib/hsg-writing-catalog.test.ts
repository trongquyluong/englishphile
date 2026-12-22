import { expect, it } from "vitest";
import { hsgWritingPrompts } from "./hsg-writing-catalog";
import { getWritingPromptBySlug, toPublicWritingPrompt } from "./writing-prompts";

it("ships 76 distinct HSG tasks with 10 additions per level and format", () => {
  expect(hsgWritingPrompts).toHaveLength(76);
  expect(new Set(hsgWritingPrompts.map(prompt => prompt.slug)).size).toBe(76);
  const existing = hsgWritingPrompts.slice(0, 16);
  const added = hsgWritingPrompts.slice(16);
  const numbers = new Set(existing.map(prompt => prompt.practiceNumber));
  for (const prompt of added) {
    expect(numbers.has(prompt.practiceNumber)).toBe(false);
    numbers.add(prompt.practiceNumber);
  }
  expect(added.map(prompt => prompt.practiceNumber)).toEqual(Array.from({ length: 60 }, (_, index) => index + 17));
  for (const [level, formats] of Object.entries({ THCS: ["paragraph", "letter", "essay"], THPT: ["summary", "report", "essay"] })) {
    for (const format of formats) {
      expect(added.filter(prompt => prompt.level === level && prompt.writingFormat === format)).toHaveLength(10);
    }
  }
  expect(getWritingPromptBySlug("machines-at-home")?.slug).toBe("machines-at-home");
  expect(getWritingPromptBySlug("hsg-writing-thpt-food-waste-collection-v1")?.writingFormat).toBe("report");
});

it("sends source provenance and prescribed length without rubric anchors", () => {
  for (const prompt of hsgWritingPrompts) {
    const visible = toPublicWritingPrompt(prompt);
    expect(visible).toMatchObject({ sourceTitle: prompt.sourceTitle, targetWordCount: prompt.targetWordCount, source: prompt.source });
    expect(visible).not.toHaveProperty("rubric");
    if (prompt.practiceNumber >= 17) expect(visible.examOrigin).toBeTruthy();
    if (prompt.writingFormat === "report") {
      expect(visible.formatLabel).toBe("Báo cáo số liệu");
      if (visible.source?.kind !== "data") throw new Error("Missing report data");
      const columns = visible.source.columns.length;
      expect(visible.source.rows.every(row => row.length === columns)).toBe(true);
    }
  }
});
