import { describe, expect, it } from "vitest";
import { readProgress } from "./model";
import { diffProgressToSync, mergeProgress, parseVocabularySyncPayload, summarizeVocabularyProgress } from "./sync";

const review = (attempts: number, dueAt: number, stage = 2) => ({ attempts, dueAt, stage });
const row = { itemId: "word-1", ...review(2, 100) };

describe("vocabulary progress reconciliation", () => {
  it("uses attempts before the due date and keeps the server value on an exact tie", () => {
    const local = { "word-1": review(7, 50, 0), "word-2": review(3, 100), "word-3": review(3, 50, 4) };
    const remote = { "word-1": review(6, 200, 4), "word-2": review(3, 150), "word-3": review(3, 50, 0), "word-4": review(1, 50) };
    expect(mergeProgress(local, remote)).toEqual({
      "word-1": local["word-1"], "word-2": remote["word-2"], "word-3": remote["word-3"], "word-4": remote["word-4"],
    });
  });

  it("returns only locally newer or locally tracked entries in the delta", () => {
    const local = {
      "local-only": review(1, 100), "same-tries": review(3, 200), "extra-tries": review(4, 0),
      "same-state": review(5, 100), "server-wins": review(3, 300),
    };
    const remote = {
      "same-tries": review(3, 150), "extra-tries": review(3, 500),
      "same-state": review(5, 100, 0), "server-wins": review(4, 200), "remote-only": review(1, 10),
    };
    expect(diffProgressToSync(local, remote)).toEqual([
      { itemId: "local-only", ...local["local-only"] },
      { itemId: "same-tries", ...local["same-tries"] },
      { itemId: "extra-tries", ...local["extra-tries"] },
    ]);
  });

  it("sanitizes both stores using the same rules as historical local progress", () => {
    const source = {
      good: { ...review(2, 100), ignored: true },
      constructor: review(8, 300),
      "UPPER-ID": review(2, 100),
      "word-2": review(0, 150),
      "word-3": review(2, -1),
      "word-4": review(2, 100, 5),
      "word-5": review(2, 10.5),
      "word-6": review(2_147_483_648, 100),
    };
    expect(readProgress(JSON.stringify(source))).toEqual({ good: review(2, 100) });
    expect(mergeProgress(source, { valid: review(1, 0), junk: null })).toEqual({ valid: review(1, 0), good: review(2, 100) });
    expect(diffProgressToSync(source, [])).toEqual([{ itemId: "good", ...review(2, 100) }]);
  });

  it("merges newer activity independently of scheduling rank and syncs the missing timestamp", () => {
    const local = { "word-1": { ...review(2, 50, 0), lastReviewedAt: 25 } };
    const remote = { "word-1": { ...review(3, 80), lastReviewedAt: 10 } };
    const updated = { ...remote["word-1"], lastReviewedAt: 25 };
    const merged = mergeProgress(local, remote);
    expect(merged).toEqual({ "word-1": updated });
    expect(diffProgressToSync(merged, remote)).toEqual([{ itemId: "word-1", ...updated }]);
    expect(diffProgressToSync(merged, merged)).toEqual([]);
    expect(readProgress(JSON.stringify({ "word-1": updated, "word-2": { ...review(0, 30, 0), lastReviewedAt: 25 } })))
      .toEqual({ "word-1": updated, "word-2": review(0, 30, 0) });
  });

  it("counts due entries at the deadline and mastered entries independently", () => {
    expect(summarizeVocabularyProgress({
      "word-1": review(2, 49),
      "word-2": review(5, 50, 4),
      "word-3": review(5, 51, 4),
    }, 50)).toEqual({ dueCount: 2, totalTracked: 3, masteredCount: 2 });
    expect(summarizeVocabularyProgress({}, 50)).toEqual({ dueCount: 0, totalTracked: 0, masteredCount: 0 });
  });
});

describe("vocabulary progress payload", () => {
  it("accepts at most 500 distinct entries", () => {
    const entries = Array.from({ length: 500 }, (_, index) => ({ ...row, itemId: `word-${index}` }));
    expect(parseVocabularySyncPayload({ entries })).toEqual(entries);
    expect(parseVocabularySyncPayload({ entries: [...entries, { ...row, itemId: "word-500" }] })).toBeNull();
    expect(parseVocabularySyncPayload({ entries: [row, row] })).toBeNull();
  });

  it("accepts the optional activity field on historical and current payloads", () => {
    const current = { ...row, itemId: "word-2", lastReviewedAt: 123 };
    expect(parseVocabularySyncPayload({ entries: [row, current] })).toEqual([row, current]);
  });

  it.each([
    null,
    { entries: [row], userId: "another-user" },
    { entries: [{ ...row, userId: "another-user" }] },
    { entries: [{ ...row, itemId: "prototype" }] },
    { entries: [{ ...row, dueAt: "100" }] },
    { entries: [{ ...row, dueAt: 8_640_000_000_000_000 }] },
    { entries: [{ ...row, attempts: 2_147_483_648 }] },
    { entries: [{ ...row, lastReviewedAt: "100" }] },
    { entries: [{ ...row, lastReviewedAt: 0 }] },
    { entries: [{ ...row, lastReviewedAt: 8_640_000_000_000_000 }] },
    { entries: [{ ...row, stage: 4.5 }] },
  ])("rejects unsupported or noncanonical payloads", (body) => {
    expect(parseVocabularySyncPayload(body)).toBeNull();
  });
});
