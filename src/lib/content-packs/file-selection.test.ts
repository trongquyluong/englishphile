import { describe, expect, it } from "vitest";

import { selectImportFiles } from "./file-selection";

const file = (fileName: string) => ({ fileName, content: "{}" });

describe("content-pack import file selection", () => {
  it("excludes only the exact PR20 rights registry without reserving historical JSON suffixes globally", () => {
    const result = selectImportFiles([
      file("rights-evidence.json"),
      file("01-listening-mcq.evidence.json"),
      file("01-listening-mcq.transcript.json"),
      file("evidence/transcripts/continue-a-conversation-v1.transcript.txt"),
      file("02-listening-short-answer.json"),
      file("01-listening-mcq.json"),
      file("manifest.json"),
    ]);

    expect(result.selected.map((entry) => entry.fileName)).toEqual([
      "01-listening-mcq.evidence.json",
      "01-listening-mcq.transcript.json",
      "02-listening-short-answer.json",
      "01-listening-mcq.json",
    ]);
    expect(result.ignoredFiles).toEqual([]);
  });

  it("preserves the all-in-one split preference", () => {
    const result = selectImportFiles([
      file("00-all-in-one-pack.json"),
      file("02-second.json"),
      file("01-first.json"),
    ]);

    expect(result.selected.map((entry) => entry.fileName)).toEqual([
      "02-second.json",
      "01-first.json",
    ]);
    expect(result.ignoredFiles).toEqual(["00-all-in-one-pack.json"]);
  });

  it("retains unrelated JSON files", () => {
    const result = selectImportFiles([
      file("transcript-notes.json"),
      file("evidence-notes.json"),
      file("01-problems.json"),
    ]);

    expect(result.selected.map((entry) => entry.fileName)).toEqual([
      "transcript-notes.json",
      "evidence-notes.json",
      "01-problems.json",
    ]);
    expect(result.ignoredFiles).toEqual([]);
  });

  it("preserves caller order for selected and ignored import files", () => {
    const result = selectImportFiles([
      file("03-third.json"),
      file("00-all-in-one-pack.json"),
      file("01-first.json"),
      file("02-second.json"),
    ]);

    expect(result.selected.map((entry) => entry.fileName)).toEqual([
      "03-third.json",
      "01-first.json",
      "02-second.json",
    ]);
    expect(result.ignoredFiles).toEqual(["00-all-in-one-pack.json"]);
  });
});
