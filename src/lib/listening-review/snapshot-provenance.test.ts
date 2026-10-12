import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CanonicalListeningSnapshotError,
  diagnoseCanonicalListeningSnapshotProvenance,
  readCanonicalListeningSnapshot,
} from "@/lib/listening-review/snapshot";
import { createListeningCreateDiagnostics } from "@/lib/listening-review/create-diagnostics";

const runGit = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  const { promisify } = await import("node:util");
  runGit.mockImplementation(promisify(actual.execFile));
  const trackedExecFile = vi.fn(actual.execFile);
  Object.defineProperty(trackedExecFile, promisify.custom, { value: runGit });
  return { ...actual, execFile: trackedExecFile };
});

const temporaryRoots: string[] = [];

beforeEach(() => {
  vi.stubEnv("VERCEL_GIT_COMMIT_SHA", undefined);
  vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", undefined);
  vi.clearAllMocks();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(temporaryRoots.splice(0).map((rootDir) => fs.rm(rootDir, { recursive: true, force: true })));
});

async function sourceDeploymentRoot() {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "englishphile-snapshot-provenance-"));
  temporaryRoots.push(rootDir);
  const packPath = path.join("content-packs", "phase2-listening-pilot-001");
  const destination = path.join(rootDir, packPath);
  await fs.mkdir(destination, { recursive: true });
  await Promise.all(["manifest.json", "01-listening-mcq.json", "02-listening-short-answer.json"].map((fileName) =>
    fs.copyFile(path.join(process.cwd(), packPath, fileName), path.join(destination, fileName))));
  return rootDir;
}

describe("Listening snapshot deployment provenance", () => {
  it("classifies absent deployment candidates and an unavailable local Git fallback without logging a candidate value", async () => {
    const rootDir = await sourceDeploymentRoot();
    const lines: string[] = [];
    const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

    await expect(diagnoseCanonicalListeningSnapshotProvenance({ rootDir, diagnostics })).rejects.toThrow(CanonicalListeningSnapshotError);

    const entries = lines.map((line) => JSON.parse(line));
    expect(entries).toEqual([
      { source: "PLATFORM_GIT_SHA", presence: "ABSENT", decision: "REJECTED", reason: "ABSENT" },
      { source: "DEPLOYMENT_FALLBACK", presence: "ABSENT", decision: "REJECTED", reason: "ABSENT" },
      { source: "LOCAL_GIT", presence: "ABSENT", decision: "REJECTED", reason: "GIT_UNAVAILABLE" },
    ]);
  });

  it("classifies a malformed platform candidate without logging it", async () => {
    const rootDir = await sourceDeploymentRoot();
    const malformed = "private-malformed-platform-candidate";
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", malformed);
    const lines: string[] = [];
    const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

    await expect(diagnoseCanonicalListeningSnapshotProvenance({ rootDir, diagnostics })).rejects.toThrow(CanonicalListeningSnapshotError);

    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { source: "PLATFORM_GIT_SHA", presence: "PRESENT", format: "INVALID_FORMAT", decision: "REJECTED", reason: "INVALID_FORMAT" },
      { source: "DEPLOYMENT_FALLBACK", presence: "ABSENT", decision: "REJECTED", reason: "ABSENT" },
    ]);
    expect(lines.join()).not.toContain(malformed);
  });

  it("classifies a valid accepted platform candidate and a valid lower-precedence fallback without changing precedence", async () => {
    const rootDir = await sourceDeploymentRoot();
    const platformCandidate = "c".repeat(40);
    const fallbackCandidate = "d".repeat(40);
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", platformCandidate);
    vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", fallbackCandidate);
    const lines: string[] = [];
    const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

    await expect(diagnoseCanonicalListeningSnapshotProvenance({ rootDir, diagnostics })).resolves.toBeUndefined();

    expect(lines.map((line) => JSON.parse(line))).toEqual([
      { source: "PLATFORM_GIT_SHA", presence: "PRESENT", format: "VALID_FORMAT", decision: "ACCEPTED" },
      { source: "DEPLOYMENT_FALLBACK", presence: "PRESENT", format: "VALID_FORMAT", decision: "REJECTED", reason: "LOWER_PRECEDENCE" },
    ]);
    expect(lines.join()).not.toContain(platformCandidate);
    expect(lines.join()).not.toContain(fallbackCandidate);
    expect(runGit).not.toHaveBeenCalled();
  });

  it("constructs a snapshot from validated deployment provenance without running Git", async () => {
    const rootDir = await sourceDeploymentRoot();
    vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", "B".repeat(40));
    const lines: string[] = [];
    const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

    const snapshot = await readCanonicalListeningSnapshot({ rootDir, diagnostics });

    expect(snapshot.gitCommitSha).toBe("b".repeat(40));
    expect(snapshot.questions).toHaveLength(8);
    expect(runGit).not.toHaveBeenCalled();
    expect(lines.join()).not.toContain("B".repeat(40));
    expect(lines.join()).not.toContain("b".repeat(40));
  });

  it("prefers the standard Vercel Git SHA over deployment provenance", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "C".repeat(40));
    vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", "d".repeat(40));

    const snapshot = await readCanonicalListeningSnapshot();

    expect(snapshot.gitCommitSha).toBe("c".repeat(40));
    expect(runGit).not.toHaveBeenCalled();
  });

  it.each(["c".repeat(40), "invalid-platform-provenance"])("preserves explicit override priority over both deployment sources case %#", async (value) => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", value);
    vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", "d".repeat(40));

    const snapshot = await readCanonicalListeningSnapshot({ gitCommitSha: "E".repeat(40) });

    expect(snapshot.gitCommitSha).toBe("e".repeat(40));
    expect(runGit).not.toHaveBeenCalled();
  });

  it.each(["", " ", "g".repeat(40), "a".repeat(39), "a".repeat(41), ` ${"a".repeat(40)}`, `${"a".repeat(40)}\n`])(
    "rejects invalid deployment provenance case %# before constructing a snapshot or running Git",
    async (value) => {
      vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", value);
      const lines: string[] = [];
      const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

      await expect(readCanonicalListeningSnapshot({ diagnostics })).rejects.toThrow(CanonicalListeningSnapshotError);

      expect(runGit).not.toHaveBeenCalled();
      expect(lines.map((line) => JSON.parse(line)).filter((entry) => entry.stage).map((entry) => entry.stage)).toEqual(["SNAPSHOT_SHA"]);
    },
  );

  it.each(["", " ", "invalid-platform-provenance", "g".repeat(40), "a".repeat(39), "a".repeat(41), ` ${"a".repeat(40)}`, `${"a".repeat(40)}\n`])(
    "uses validated deployment provenance when the generic platform SHA is invalid case %#",
    async (value) => {
      const rootDir = await sourceDeploymentRoot();
      vi.stubEnv("VERCEL_GIT_COMMIT_SHA", value);
      vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", "D".repeat(40));
      const lines: string[] = [];
      const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

      const snapshot = await readCanonicalListeningSnapshot({ rootDir, diagnostics });

      expect(snapshot.gitCommitSha).toBe("d".repeat(40));
      expect(snapshot.questions).toHaveLength(8);
      expect(runGit).not.toHaveBeenCalled();
      expect(lines.join()).not.toContain("D".repeat(40));
      expect(lines.join()).not.toContain("d".repeat(40));
      if (value.length > 1) expect(lines.join()).not.toContain(value);
    },
  );

  it.each(["invalid-deployment-provenance", "g".repeat(40), "a".repeat(39), "a".repeat(41), ` ${"a".repeat(40)}`, `${"a".repeat(40)}\n`])(
    "rejects malformed deployment provenance after an invalid generic platform SHA case %#",
    async (value) => {
      vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "invalid-platform-provenance");
      vi.stubEnv("LISTENING_REVIEW_DEPLOYMENT_GIT_SHA", value);
      const lines: string[] = [];
      const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

      await expect(readCanonicalListeningSnapshot({ diagnostics })).rejects.toThrow(CanonicalListeningSnapshotError);

      expect(runGit).not.toHaveBeenCalled();
      expect(lines.map((line) => JSON.parse(line)).filter((entry) => entry.stage).map((entry) => entry.stage)).toEqual(["SNAPSHOT_SHA"]);
      expect(lines.join()).not.toContain(value);
      expect(lines.join()).not.toContain("invalid-platform-provenance");
    },
  );

  it.each([undefined, "invalid-platform-provenance"])(
    "fails at SNAPSHOT_SHA without a valid candidate in a source deployment without Git case %#",
    async (value) => {
      const rootDir = await sourceDeploymentRoot();
      vi.stubEnv("VERCEL_GIT_COMMIT_SHA", value);
      const lines: string[] = [];
      const diagnostics = createListeningCreateDiagnostics({ sink: (line) => lines.push(line) });

      await expect(readCanonicalListeningSnapshot({ rootDir, diagnostics })).rejects.toThrow(CanonicalListeningSnapshotError);

      expect(lines.map((line) => JSON.parse(line)).filter((entry) => entry.stage).map((entry) => entry.stage)).toEqual(["SNAPSHOT_SHA"]);
      if (value !== undefined) expect(runGit).not.toHaveBeenCalled();
    },
  );

  it("keeps the real local Git fallback when both deployment sources are absent", async () => {
    const expectedSha = execFileSync("git", ["rev-parse", "HEAD"], { cwd: process.cwd(), encoding: "utf8" }).trim();

    const snapshot = await readCanonicalListeningSnapshot();

    expect(snapshot.gitCommitSha).toBe(expectedSha);
    expect(runGit).toHaveBeenCalledExactlyOnceWith("git", ["rev-parse", "HEAD"], { cwd: process.cwd() });
  });
});
