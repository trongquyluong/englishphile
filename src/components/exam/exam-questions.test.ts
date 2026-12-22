import { describe, expect, it } from "vitest";
import { getGapTargets, optionDisplay, optionLayout, splitRemovedParagraphs, usedOptions } from "./exam-questions";

describe("adaptive exam choices", () => {
  it("keeps answer IDs while removing redundant visible prefixes", () => {
    const options = [{ id: "A", text: " a.) " }, { id: "B", text: "" }].map(optionDisplay);
    expect(options.map(({ id, display }) => [id, display])).toEqual([["A", "A"], ["B", "B"]]);
    expect(optionLayout(options)).toBe("token");
    expect(optionLayout([{ id: "C", text: "Not Given" }].map(optionDisplay))).toBe("phrase");
    expect(optionLayout([{ id: "C", text: "This choice occupies the full width of its row." }].map(optionDisplay))).toBe("list");
  });

  it("marks only answers from other questions with the same short pool", () => {
    const options = [{ id: "A", text: "A" }, { id: "B", text: "B" }];
    const target = { id: "q2", number: 75, options };
    const siblings = [
      { id: "q1", number: 74, options: [...options].reverse() },
      target,
      { id: "q3", number: 76, options: [{ id: "A", text: "Yes" }, { id: "B", text: "No" }] },
    ];
    expect([...usedOptions(target, siblings, { q1: "A", q3: "B" })]).toEqual([["A", [74]]]);
    expect(usedOptions(target, siblings, { q1: "A", q2: "B" }).size).toBe(0);
  });
});

describe("legacy passage enhancement", () => {
  it("separates a standalone heading followed by a complete lettered list", () => {
    const text = "The lights went out. [74]\r\n\r\nRemoved paragraphs (A–C)\r\n\r\nA. The storm moved closer.\r\n(B) Their torches were ready.\r\nC\r\nThey went downstairs.";
    expect(splitRemovedParagraphs(text)).toMatchObject({
      passage: "The lights went out. [74]",
      removed: text.slice(text.indexOf("Removed")),
      range: "A–C",
      heading: "Removed paragraphs (A–C)",
      paragraphs: [
        { label: "A", text: "The storm moved closer." },
        { label: "B", text: "Their torches were ready." },
        { label: "C", text: "They went downstairs." },
      ],
    });
  });

  it.each([
    "The heading says Removed paragraphs (A–H).\nA. First.\nB. Second.",
    "Main text.\nRemoved paragraphs (A–H)\nA. First.\nB. Second.",
    "Main text.\nRemoved paragraphs\nA. First.\nC. Third.",
    "Main text.\nRemoved paragraphs\nA.\nB. Second.",
  ])("keeps ambiguous or incomplete material in the original flow", (text) => {
    expect(splitRemovedParagraphs(text)).toBeNull();
  });

  it("links only unambiguous numbered gaps to their questions", () => {
    const text = "A reference [73] and a gap [74]. Repeated [75] [75].";
    const questions = [
      { id: "ref", number: 73, prompt: "Which year was it?" },
      { id: "gap", number: 74, prompt: "Gap [74]" },
      { id: "repeated", number: 75, prompt: "Gap [75]" },
    ];
    expect([...getGapTargets(text, questions).keys()]).toEqual([74]);
  });
});
