import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getListeningReviewSessionView,
  readCanonicalListeningReviewSource,
} from "@/lib/listening-review/view";

const PACK_DIRECTORY = path.join(process.cwd(), "content-packs", "phase2-listening-pilot-001");
const PACK_FILES = ["manifest.json", "01-listening-mcq.json", "02-listening-short-answer.json"] as const;
const temporaryRoots: string[] = [];

type MutableQuestion = {
  answer: { correctOptionId: string };
  explanation: string;
  metadata: {
    questionNumber: number;
    distractorRationales: { A: string };
    listening: { transcript: { text: string } };
  };
};

type MutableQuestionPack = {
  problems: Array<{ questions: MutableQuestion[] }>;
};

type MutableManifest = {
  totalQuestions: number;
  files: Array<{ questions: number }>;
};

async function copiedPackRoot() {
  const rootDir = await fs.mkdtemp(path.join(os.tmpdir(), "englishphile-listening-review-view-"));
  temporaryRoots.push(rootDir);
  const destination = path.join(rootDir, "content-packs", "phase2-listening-pilot-001");
  await fs.mkdir(destination, { recursive: true });
  await Promise.all(PACK_FILES.map((fileName) => fs.copyFile(path.join(PACK_DIRECTORY, fileName), path.join(destination, fileName))));
  return rootDir;
}

async function mutatePack<T>(rootDir: string, fileName: (typeof PACK_FILES)[number], mutate: (value: T) => void) {
  const filePath = path.join(rootDir, "content-packs", "phase2-listening-pilot-001", fileName);
  const value = JSON.parse(await fs.readFile(filePath, "utf8")) as T;
  mutate(value);
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((rootDir) => fs.rm(rootDir, { recursive: true, force: true })));
});

describe("Listening review admin view", () => {
  it("reads the snapshot and canonical review source atomically", async () => {
    const readFile = vi.spyOn(fs, "readFile");
    const parse = vi.spyOn(JSON, "parse");
    const source = await readCanonicalListeningReviewSource({ gitCommitSha: "a".repeat(40) });

    expect(source.reviewDto.snapshot).toBe(source.snapshot);
    expect(source.reviewDto.snapshot).toEqual(source.snapshot);
    expect(source.reviewDto.questions).toHaveLength(8);
    expect(source.reviewDto.questions.map((question) => question.questionId))
      .toEqual(source.snapshot.questions.map((question) => question.questionId));
    expect(source.reviewDto.questions.map((question) => question.questionHash))
      .toEqual(source.snapshot.questions.map((question) => question.questionHash));
    expect(readFile).toHaveBeenCalledTimes(3);
    expect(parse).toHaveBeenCalledTimes(3);
    expect(readFile.mock.calls.map(([filePath]) => path.basename(String(filePath))).sort())
      .toEqual(["01-listening-mcq.json", "02-listening-short-answer.json", "manifest.json"]);
    readFile.mockRestore();
    parse.mockRestore();
  });

  it("returns stale before every private revision or evidence read", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        version: 7,
        creatorUserId: "creator-admin",
        snapshotJson: { ...source.snapshot, packHash: "f".repeat(64) },
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    )).resolves.toEqual({ kind: "STALE", sessionId: "session-a", state: "IN_REVIEW", version: 7, canManageLifecycle: false, reason: "CANONICAL_SOURCE_CHANGED" });
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it.each([
    ["answer", async (rootDir: string) => mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions[0].answer.correctOptionId = "B"; })],
    ["explanation", async (rootDir: string) => mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions[0].explanation += " Bổ sung."; })],
    ["transcript", async (rootDir: string) => mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions[0].metadata.listening.transcript.text += "\nMore."; })],
    ["metadata", async (rootDir: string) => mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions[0].metadata.distractorRationales.A += " Bổ sung."; })],
    ["order", async (rootDir: string) => mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { [pack.problems[0].questions[0], pack.problems[0].questions[1]] = [pack.problems[0].questions[1], pack.problems[0].questions[0]]; })],
    ["cardinality", async (rootDir: string) => {
      await mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions.pop(); });
      await mutatePack<MutableManifest>(rootDir, "manifest.json", (manifest) => { manifest.totalQuestions = 7; manifest.files[0].questions = 3; });
    }],
    ["question ID", async (rootDir: string) => mutatePack<MutableQuestionPack>(rootDir, "01-listening-mcq.json", (pack) => { pack.problems[0].questions[0].metadata.questionNumber = 9; })],
  ])("returns exact STALE for a valid canonical %s change before private reads", async (_label, mutate) => {
    const stored = await readCanonicalListeningReviewSource({ gitCommitSha: "a".repeat(40) });
    const rootDir = await copiedPackRoot();
    await mutate(rootDir);
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a", state: "IN_REVIEW", version: 7, creatorUserId: "creator-admin", snapshotJson: stored.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: () => readCanonicalListeningReviewSource({ rootDir, gitCommitSha: "a".repeat(40) }), repository },
    )).resolves.toEqual({ kind: "STALE", sessionId: "session-a", state: "IN_REVIEW", version: 7, canManageLifecycle: false, reason: "CANONICAL_SOURCE_CHANGED" });
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it("fails closed for a malformed source without reading private records", async () => {
    const stored = await readCanonicalListeningReviewSource({ gitCommitSha: "a".repeat(40) });
    const rootDir = await copiedPackRoot();
    await mutatePack<MutableManifest>(rootDir, "manifest.json", (manifest) => { manifest.totalQuestions = 7; });
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a", state: "IN_REVIEW", version: 7, creatorUserId: "creator-admin", snapshotJson: stored.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: () => readCanonicalListeningReviewSource({ rootDir, gitCommitSha: "a".repeat(40) }), repository },
    )).rejects.toThrow("Canonical Listening snapshot is unavailable.");
    expect(repository.readSessionForView).not.toHaveBeenCalled();
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it("returns exact STALE when the canonical question hash changes", async () => {
    const stored = await readCanonicalListeningReviewSource({ gitCommitSha: "a".repeat(40) });
    const currentSnapshot = {
      ...stored.snapshot,
      questions: stored.snapshot.questions.map((question, index) => index === 0
        ? { ...question, questionHash: "f".repeat(64) }
        : question),
    };
    const current = {
      snapshot: currentSnapshot,
      reviewDto: {
        snapshot: currentSnapshot,
        questions: stored.reviewDto.questions.map((question, index) => index === 0
          ? { ...question, questionHash: "f".repeat(64) }
          : question),
      },
    };
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a", state: "IN_REVIEW", version: 7, creatorUserId: "creator-admin", snapshotJson: stored.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => current, repository },
    )).resolves.toEqual({ kind: "STALE", sessionId: "session-a", state: "IN_REVIEW", version: 7, canManageLifecycle: false, reason: "CANONICAL_SOURCE_CHANGED" });
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it("returns only a summary to an unassigned admin", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        version: 7,
        creatorUserId: "admin-a",
        snapshotJson: source.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "another-admin" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    )).resolves.toEqual({ kind: "SUMMARY_ONLY", sessionId: "session-a", state: "IN_REVIEW", version: 7, canManageLifecycle: true });
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it("projects a content reviewer allowlist without database or Blob internals", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        version: 7,
        creatorUserId: "admin-a",
        snapshotJson: source.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a", passwordHash: "secret" }],
      }),
      listRevisionsForView: vi.fn().mockResolvedValue({ items: [{
        id: "revision-a", targetKind: "QUESTION", targetKey: source.snapshot.questions[0].questionId,
        result: "NEEDS_CHANGES", checklistJson: { LINGUISTICALLY_CORRECT: true },
        note: "<img src=x onerror=alert('note')>",
        submittedAt: new Date("2026-08-22T00:00:00.000Z"), stale: false, rawNote: "secret",
      }, {
        id: "delivery-private", targetKind: "DELIVERY", targetKey: "private-cell",
        result: "BLOCKED", checklistJson: {}, note: "delivery-private-note",
        submittedAt: new Date("2026-08-22T00:00:01.000Z"), stale: false,
      }], truncated: true }),
      listEvidenceForView: vi.fn().mockResolvedValue({ items: [{
        id: "evidence-<script>", uploadId: "upload-a", questionReviewId: "revision-a", deliveryCheckId: null,
        kind: "SCREENSHOT", mimeType: "image/png", byteLength: 12,
        sha256: "a".repeat(64), uploadedAt: new Date("2026-08-22T00:00:00.000Z"),
        retentionStatus: "ACTIVE", objectPathname: "private/blob-token", rawBlobUrl: "secret",
      }, {
        id: "delivery-evidence", uploadId: "upload-delivery", questionReviewId: null, deliveryCheckId: "delivery-private",
        kind: "SCREEN_RECORDING", mimeType: "video/mp4", byteLength: 24,
        sha256: "b".repeat(64), uploadedAt: new Date("2026-08-22T00:00:01.000Z"),
        retentionStatus: "ACTIVE",
      }], truncated: false }),
    };

    const view = await getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    );
    expect(view.kind).toBe("CURRENT");
    expect(view).toMatchObject({
      kind: "CURRENT",
      version: 7,
      canManageLifecycle: true,
      historyTruncated: true,
      revisions: [{
        id: "revision-a",
        targetKind: "QUESTION",
        result: "NEEDS_CHANGES",
        checklist: { LINGUISTICALLY_CORRECT: true },
        note: "<img src=x onerror=alert('note')>",
        evidence: [{
          id: "evidence-<script>",
          uploadId: "upload-a",
          kind: "SCREENSHOT",
          mimeType: "image/png",
          byteLength: 12,
          sha256: "a".repeat(64),
          retentionStatus: "ACTIVE",
        }],
      }],
    });
    expect(view).not.toHaveProperty("evidence");
    expect(repository.listRevisionsForView).toHaveBeenCalledWith({ sessionId: "session-a", targetKind: "QUESTION" });
    expect(repository.listEvidenceForView).toHaveBeenCalledWith({
      sessionId: "session-a",
      targetKind: "QUESTION",
      revisionIds: ["revision-a"],
    });
    expect(JSON.stringify(view)).toContain('"transcript"');
    expect(JSON.stringify(view)).toContain('"answer"');
    expect(JSON.stringify(view)).not.toMatch(/passwordHash|rawBlobUrl|objectPathname|blob-token|rawNote|delivery-private-note|delivery-evidence/);
  });

  it("omits answer and explanation from the delivery reviewer source", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        version: 7,
        creatorUserId: "creator-admin",
        snapshotJson: source.snapshot,
        assignments: [{ role: "DELIVERY_REVIEWER", reviewerUserId: "admin-b" }],
      }),
      listRevisionsForView: vi.fn().mockResolvedValue({ items: [], truncated: false }),
      listEvidenceForView: vi.fn().mockResolvedValue({ items: [], truncated: false }),
    };

    const view = await getListeningReviewSessionView(
      { actorUserId: "admin-b", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    );
    expect(view.kind).toBe("CURRENT");
    if (view.kind !== "CURRENT") return;
    expect(view.audience).toBe("DELIVERY_REVIEWER");
    expect(view.historyTruncated).toBe(false);
    expect(repository.listRevisionsForView).toHaveBeenCalledWith({ sessionId: "session-a", targetKind: "DELIVERY" });
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
    expect(JSON.stringify(view.source)).not.toMatch(/"answer"\s*:|"explanation"\s*:/);
  });
});
