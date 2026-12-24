import { describe, expect, it, vi } from "vitest";
import type { MockPaper } from "@/lib/timed-mock/paper";
import { drillFilters } from "./contracts";
import { selectDrillQuestions } from "./drill.server";

vi.mock("server-only", () => ({}));

function source(id: number, title: string, category: MockPaper["sections"][number]["category"] = "LEXICO_GRAMMAR") {
  const question = { id: "q" + id, type: "text" as const, points: 1, variants: ["answer"], prompt: "Example" };
  return { id, question, index: 0, section: { id: "part", title, category, instructions: "", questions: [question] } };
}

describe("mistake drill by task type", () => {
  it("filters before the limit, preserves order, and matches cloze across sections", () => {
    const distractors = Array.from({ length: 42 }, (_, index) => source(index, "Word Formation"));
    const matches = Array.from({ length: 11 }, (_, index) => source(50 + index, "Open Cloze", index % 2 ? "READING" : "LEXICO_GRAMMAR"));
    const candidates = [...distractors, ...matches];
    expect(selectDrillQuestions(candidates, "open_cloze")).toEqual(matches.slice(0, 10));
    expect(selectDrillQuestions(candidates)).toEqual(distractors.slice(0, 10));
    expect(selectDrillQuestions(candidates, "sentence_transformation")).toEqual([]);
  });

  it("accepts legacy filters and rejects unrecognized task types", () => {
    expect(drillFilters.safeParse({ category: "READING", level: "THPT" }).success).toBe(true);
    expect(drillFilters.safeParse({ taskType: "reading_matching" }).success).toBe(true);
    expect(drillFilters.safeParse({ taskType: "invalid" }).success).toBe(false);
  });
});
