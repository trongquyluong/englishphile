import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  CanonicalListeningSnapshotError,
  readCanonicalListeningSnapshot,
  stableCanonicalJson,
} from "@/lib/listening-review/snapshot";
import { createListeningCreateDiagnostics } from "@/lib/listening-review/create-diagnostics";

const PACK_DIRECTORY = path.join(process.cwd(), "content-packs", "phase2-listening-pilot-001");
const PACK_FILES = ["manifest.json", "01-listening-mcq.json", "02-listening-short-answer.json"] as const;
const EXPECTED_QUESTION_IDS = [
  "phase2-listening-pilot-001-conversation-strategies:q1",
  "phase2-listening-pilot-001-conversation-strategies:q2",
  "phase2-listening-pilot-001-conversation-strategies:q3",
  "phase2-listening-pilot-001-conversation-strategies:q4",
  "phase2-listening-pilot-001-living-science-exhibit:q1",
  "phase2-listening-pilot-001-living-science-exhibit:q2",
  "phase2-listening-pilot-001-living-science-exhibit:q3",
  "phase2-listening-pilot-001-living-science-exhibit:q4",
] as const;

type MutableQuestion = {
  type: string;
  prompt: string;
  metadata: {
    questionNumber: number;
    listening?: { audio?: { assetRef?: string } };
  };
};

type MutablePack = {
  totalQuestions?: number;
  problems: Array<{
    metadata: { reviewStatus: string };
    questions: MutableQuestion[];
  }>;
};

const temporaryRoots: string[] = [];

async function copiedPackRoot() {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "englishphile-listening-snapshot-"));
  temporaryRoots.push(rootDir);
  const destination = path.join(rootDir, "content-packs", "phase2-listening-pilot-001");
  await fs.mkdir(destination, { recursive: true });
  await Promise.all(PACK_FILES.map(async (fileName) => {
    await fs.copyFile(path.join(PACK_DIRECTORY, fileName), path.join(destination, fileName));
  }));
  return rootDir;
}

async function mutateJson(rootDir: string, fileName: (typeof PACK_FILES)[number], mutate: (value: MutablePack) => void) {
  const filePath = path.join(rootDir, "content-packs", "phase2-listening-pilot-001", fileName);
  const value = JSON.parse(await fs.readFile(filePath, "utf8")) as MutablePack;
  mutate(value);
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((rootDir) => fs.rm(rootDir, { recursive: true, force: true })));
});

describe("stableCanonicalJson", () => {
  it("sorts own plain-object keys while preserving array order", () => {
    expect(stableCanonicalJson({ z: [3, { b: true, a: null }], a: "x" }))
      .toBe('{"a":"x","z":[3,{"a":null,"b":true}]}');
  });

  it("rejects accessors without invoking them", () => {
    let getterCalls = 0;
    const value = {};
    Object.defineProperty(value, "secret", {
      enumerable: true,
      get() {
        getterCalls += 1;
        return "must-not-read";
      },
    });

    expect(() => stableCanonicalJson(value)).toThrow(CanonicalListeningSnapshotError);
    expect(getterCalls).toBe(0);
  });

  it("rejects non-canonical JavaScript values", () => {
    const sparse = ["first", , "third"];
    const numericLookingKey = ["first", "second"] as string[] & { "01"?: string };
    numericLookingKey["01"] = "must-not-disappear";
    const inherited = Object.create({ inherited: true });
    inherited.own = true;
    const inheritedArray = ["only"] as string[] & { inherited?: boolean };
    Object.setPrototypeOf(inheritedArray, { inherited: true });
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;

    for (const value of [undefined, Number.NaN, Infinity, Symbol("x"), () => undefined, sparse, numericLookingKey, inherited, inheritedArray, cyclic]) {
      expect(() => stableCanonicalJson(value)).toThrow(CanonicalListeningSnapshotError);
    }
  });
});

describe("readCanonicalListeningSnapshot", () => {
  it.each([
    ["sha", "SNAPSHOT_SHA"], ["files", "CANONICAL_PACK_LOOKUP"], ["questions", "EIGHT_QUESTION_VALIDATION"],
  ])("identifies the %s source boundary without exposing paths or content", async (failure, stage) => {
    const rootDir = await copiedPackRoot();
    if (failure === "files") await fs.unlink(path.join(rootDir, "content-packs", "phase2-listening-pilot-001", "manifest.json"));
    if (failure === "questions") await mutateJson(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions.pop(); });
    const lines: string[] = [];
    const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });
    await expect(readCanonicalListeningSnapshot({ rootDir, gitCommitSha: failure === "sha" ? "invalid" : "a".repeat(40), diagnostics }))
      .rejects.toThrow(CanonicalListeningSnapshotError);
    const entries = lines.map((line) => JSON.parse(line));
    expect(entries.filter((entry) => entry.stage && !entry.success).map((entry) => entry.stage)).toEqual([stage]);
    expect(lines.join()).not.toContain(rootDir);
    expect(lines.join()).not.toContain("manifest.json");
  });
  it("binds the eight authored Listening questions in their fixed source order with unique hashes", async () => {
    const snapshot = await readCanonicalListeningSnapshot({
      rootDir: process.cwd(),
      gitCommitSha: "A".repeat(40),
    });

    expect(snapshot).toMatchObject({
      contractVersion: 1,
      packId: "phase2-listening-pilot-001",
      gitCommitSha: "a".repeat(40),
    });
    expect(snapshot.questions.map((question) => question.questionId)).toEqual(EXPECTED_QUESTION_IDS);
    expect(snapshot.questions.map((question) => question.orderIndex)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(snapshot.questions.every((question) => /^[a-f0-9]{64}$/.test(question.questionHash))).toBe(true);
    expect(new Set(snapshot.questions.map((question) => question.questionHash)).size).toBe(8);
    expect(snapshot.packHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("changes only the affected question hash and the pack hash when an authored question changes", async () => {
    const rootDir = await copiedPackRoot();
    const before = await readCanonicalListeningSnapshot({ rootDir, gitCommitSha: "b".repeat(40) });
    await mutateJson(rootDir, "01-listening-mcq.json", (pack) => {
      pack.problems[0].questions[0].prompt = `${pack.problems[0].questions[0].prompt} `;
    });
    const after = await readCanonicalListeningSnapshot({ rootDir, gitCommitSha: "b".repeat(40) });

    expect(after.questions[0].questionHash).not.toBe(before.questions[0].questionHash);
    expect(after.questions.slice(1).map((question) => question.questionHash))
      .toEqual(before.questions.slice(1).map((question) => question.questionHash));
    expect(after.packHash).not.toBe(before.packHash);
  });

  it("does not mutate the parsed source data while producing a stable snapshot", async () => {
    const rootDir = await copiedPackRoot();
    const filePath = path.join(rootDir, "content-packs", "phase2-listening-pilot-001", "01-listening-mcq.json");
    const before = await fs.readFile(filePath, "utf8");

    await readCanonicalListeningSnapshot({ rootDir, gitCommitSha: "c".repeat(40) });

    expect(await fs.readFile(filePath, "utf8")).toBe(before);
  });

  it("rejects invalid git SHAs before creating a snapshot", async () => {
    await expect(readCanonicalListeningSnapshot({ rootDir: process.cwd(), gitCommitSha: "not-a-sha" }))
      .rejects.toThrow(CanonicalListeningSnapshotError);
  });

  it("rejects changed manifest totals", async () => {
    const rootDir = await copiedPackRoot();
    await mutateJson(rootDir, "manifest.json", (manifest) => { manifest.totalQuestions = 7; });

    await expect(readCanonicalListeningSnapshot({ rootDir, gitCommitSha: "d".repeat(40) }))
      .rejects.toThrow(CanonicalListeningSnapshotError);
  });

  it("rejects a non-Listening question or missing human sign-off", async () => {
    const nonListeningRoot = await copiedPackRoot();
    await mutateJson(nonListeningRoot, "01-listening-mcq.json", (pack) => { pack.problems[0].questions[0].type = "READING_MCQ"; });
    await expect(readCanonicalListeningSnapshot({ rootDir: nonListeningRoot, gitCommitSha: "e".repeat(40) }))
      .rejects.toThrow(CanonicalListeningSnapshotError);

    const signOffRoot = await copiedPackRoot();
    await mutateJson(signOffRoot, "02-listening-short-answer.json", (pack) => { pack.problems[0].metadata.reviewStatus = "APPROVED"; });
    await expect(readCanonicalListeningSnapshot({ rootDir: signOffRoot, gitCommitSha: "e".repeat(40) }))
      .rejects.toThrow(CanonicalListeningSnapshotError);
  });

  it("rejects seven, nine, duplicate, missing, and reordered question IDs", async () => {
    const scenarios: Array<[string, (pack: MutablePack) => void]> = [
      ["seven", (pack) => { pack.problems[0].questions.pop(); }],
      ["nine", (pack) => { pack.problems[0].questions.push(structuredClone(pack.problems[0].questions[0])); pack.problems[0].questions[4].metadata.questionNumber = 5; }],
      ["duplicate", (pack) => { pack.problems[0].questions[1].metadata.questionNumber = 1; }],
      ["missing", (pack) => { pack.problems[0].questions[1].metadata.questionNumber = 9; }],
      ["reordered", (pack) => { [pack.problems[0].questions[0], pack.problems[0].questions[1]] = [pack.problems[0].questions[1], pack.problems[0].questions[0]]; }],
    ];

    for (const [, mutate] of scenarios) {
      const rootDir = await copiedPackRoot();
      await mutateJson(rootDir, "01-listening-mcq.json", mutate);
      await expect(readCanonicalListeningSnapshot({ rootDir, gitCommitSha: "f".repeat(40) }))
        .rejects.toThrow(CanonicalListeningSnapshotError);
    }
  });
});
