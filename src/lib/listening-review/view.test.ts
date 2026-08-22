import { describe, expect, it, vi } from "vitest";

import {
  getListeningReviewSessionView,
  readCanonicalListeningReviewSource,
} from "@/lib/listening-review/view";

describe("Listening review admin view", () => {
  it("reads the snapshot and canonical review source atomically", async () => {
    const source = await readCanonicalListeningReviewSource();

    expect(source.reviewDto.snapshot).toEqual(source.snapshot);
    expect(source.reviewDto.questions).toHaveLength(8);
  });

  it("returns stale before every private revision or evidence read", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        snapshotJson: { ...source.snapshot, packHash: "f".repeat(64) },
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    )).resolves.toEqual({ kind: "STALE", sessionId: "session-a", reason: "CANONICAL_SOURCE_CHANGED" });
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it("returns only a summary to an unassigned admin", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        snapshotJson: source.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "another-admin" }],
      }),
      listRevisionsForView: vi.fn(),
      listEvidenceForView: vi.fn(),
    };

    await expect(getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    )).resolves.toEqual({ kind: "SUMMARY_ONLY", sessionId: "session-a", state: "IN_REVIEW" });
    expect(repository.listRevisionsForView).not.toHaveBeenCalled();
    expect(repository.listEvidenceForView).not.toHaveBeenCalled();
  });

  it("projects a content reviewer allowlist without database or Blob internals", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        snapshotJson: source.snapshot,
        assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a", passwordHash: "secret" }],
      }),
      listRevisionsForView: vi.fn().mockResolvedValue([{
        id: "revision-a", targetKind: "QUESTION", targetKey: source.snapshot.questions[0].questionId,
        result: "PASS", submittedAt: new Date("2026-08-22T00:00:00.000Z"), stale: false, rawNote: "secret",
      }]),
      listEvidenceForView: vi.fn().mockResolvedValue([{
        id: "evidence-a", kind: "SCREENSHOT", mimeType: "image/png", byteLength: 12,
        sha256: "a".repeat(64), uploadedAt: new Date("2026-08-22T00:00:00.000Z"),
        retentionStatus: "ACTIVE", objectPathname: "private/blob-token", rawBlobUrl: "secret",
      }]),
    };

    const view = await getListeningReviewSessionView(
      { actorUserId: "admin-a", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    );
    expect(view.kind).toBe("CURRENT");
    expect(JSON.stringify(view)).toContain('"transcript"');
    expect(JSON.stringify(view)).toContain('"answer"');
    expect(JSON.stringify(view)).not.toMatch(/passwordHash|rawBlobUrl|objectPathname|blob-token|rawNote/);
  });

  it("omits answer and explanation from the delivery reviewer source", async () => {
    const source = await readCanonicalListeningReviewSource();
    const repository = {
      readSessionForView: vi.fn().mockResolvedValue({
        id: "session-a",
        state: "IN_REVIEW",
        snapshotJson: source.snapshot,
        assignments: [{ role: "DELIVERY_REVIEWER", reviewerUserId: "admin-b" }],
      }),
      listRevisionsForView: vi.fn().mockResolvedValue([]),
      listEvidenceForView: vi.fn().mockResolvedValue([]),
    };

    const view = await getListeningReviewSessionView(
      { actorUserId: "admin-b", sessionId: "session-a" },
      { readCanonicalSource: async () => source, repository },
    );
    expect(view.kind).toBe("CURRENT");
    if (view.kind !== "CURRENT") return;
    expect(view.audience).toBe("DELIVERY_REVIEWER");
    expect(JSON.stringify(view.source)).not.toMatch(/"answer"\s*:|"explanation"\s*:/);
  });
});
