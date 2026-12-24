import { describe, expect, it } from "vitest";
import { highlightPieces, highlightStorageKey, paintHighlight, readHighlights, removeHighlight, type PassageHighlight } from "./passage-highlights";

const text = "A 📚 Tiếng Việt <em> & ‘words’";
const yellow: PassageHighlight = { id: "base", start: 2, end: 15, color: "yellow" };

describe("passage highlight offsets", () => {
  it("overpaints a nested range and keeps both outer pieces without mutating the input", () => {
    const blue = { id: "next", start: 5, end: 10, color: "blue" } as const;
    const painted = paintHighlight([yellow], blue, text);
    expect(painted).toEqual([
      { ...yellow, end: 5 },
      blue,
      { ...yellow, id: "next-right", start: 10 },
    ]);
    expect(removeHighlight(painted, "next")).toEqual([painted[0], painted[2]]);
    expect(yellow.end).toBe(15);
  });

  it("coalesces touching colors and clips both sides of a spanning overlap", () => {
    const right = { id: "right", start: 16, end: 20, color: "yellow" } as const;
    const bridged = paintHighlight([yellow, right], { id: "bridge", start: 13, end: 18, color: "yellow" }, text);
    expect(bridged).toEqual([{ ...yellow, end: 20 }]);
    expect(paintHighlight([yellow, { ...right, color: "blue" }], { id: "next", start: 8, end: 18, color: "green" }, text)).toEqual([
      { ...yellow, end: 8 }, { id: "next", start: 8, end: 18, color: "green" }, { ...right, start: 18, color: "blue" },
    ]);
  });

  it("keeps surrogate pairs and punctuation intact when slicing rendered text", () => {
    expect(paintHighlight([], { id: "bad", start: 3, end: 5, color: "blue" }, text)).toEqual([]);
    const pieces = highlightPieces(text, 0, [yellow]);
    expect(pieces.map((piece) => piece.text).join("")).toBe(text);
    expect(pieces[1].text).toBe("📚 Tiếng Việt");
    expect(readHighlights(JSON.stringify([yellow, { ...yellow, id: "bad", start: 3 }]), text)).toEqual([yellow]);
    expect(readHighlights("{", text)).toEqual([]);
    expect(highlightStorageKey("gym-123", text)).toMatch(/^ep:highlights:gym-123:/);
    expect(highlightStorageKey("gym-123", "Changed passage")).not.toBe(highlightStorageKey("gym-123", text));
  });
});
