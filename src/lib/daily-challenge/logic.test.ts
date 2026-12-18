import { describe, expect, it } from "vitest";
import { pickDailyProblem } from "./logic";

const date = "2026-12-18";
const reading = { id: "reading", skillType: "READING", estimatedMinutes: 12 };
const cloze = { id: "cloze", skillType: "OPEN_CLOZE", estimatedMinutes: 15 };
const longer = { id: "longer", skillType: "MULTIPLE_CHOICE", estimatedMinutes: 20 };

describe("daily challenge selection", () => {
  it("is stable on the same date regardless of candidate order", () => {
    const candidates = [reading, cloze, longer];
    const picked = pickDailyProblem(candidates, date, []);
    expect(picked).not.toBeNull();
    expect(pickDailyProblem([...candidates].reverse(), date, [])).toEqual(picked);
    expect(pickDailyProblem(candidates, date, [])).toEqual(picked);
  });

  it("deduplicates the last 30 days before falling back to a long unused problem", () => {
    expect(pickDailyProblem([reading, cloze, longer], date, [reading.id, cloze.id], "READING")).toBe(longer);
    expect(pickDailyProblem([reading, cloze], date, [reading.id, cloze.id])).toBe(cloze);
  });

  it("rotates away from yesterday's skill among short, unused problems", () => {
    expect(pickDailyProblem([reading, cloze], date, [], "READING")).toBe(cloze);
    expect(pickDailyProblem([reading, cloze], date, [], "OPEN_CLOZE")).toBe(reading);
  });

  it("prefers short problems and falls back when none take 15 minutes or less", () => {
    expect(pickDailyProblem([reading, longer], date, [])).toBe(reading);
    expect(pickDailyProblem([longer], date, [])).toBe(longer);
    expect(pickDailyProblem([], date, [])).toBeNull();
  });
});
