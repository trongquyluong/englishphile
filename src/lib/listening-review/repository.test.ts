import { describe, expect, it, vi } from "vitest";

const viewPrisma = vi.hoisted(() => ({ transaction: vi.fn() }));

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: viewPrisma.transaction } }));

import { requireContentAdminInTransaction } from "@/lib/auth/content-admin-transaction";
import {
  createListeningReviewViewRepository,
  PrismaListeningReviewRepository,
} from "@/lib/listening-review/repository";

function normalizedSql(call: readonly unknown[]): string {
  const render = (strings: readonly string[], values: readonly unknown[]): string => strings.map((part, index) => {
    const value = values[index];
    if (value && typeof value === "object" && "strings" in value && "values" in value) {
      return `${part}${render(
        (value as { strings: readonly string[] }).strings,
        (value as { values: readonly unknown[] }).values,
      )}`;
    }
    return index < values.length ? `${part}?` : part;
  }).join("");
  const [strings, ...values] = call;
  if (!Array.isArray(strings)) throw new Error("Expected a tagged SQL template.");
  return render(strings, values).replace(/\s+/g, " ").trim();
}

function queryValues(call: readonly unknown[]): unknown[] {
  const collect = (value: unknown): unknown[] => {
    if (value && typeof value === "object" && "values" in value) {
      return (value as { values: readonly unknown[] }).values.flatMap(collect);
    }
    return [value];
  };
  return call.slice(1).flatMap(collect);
}

function queryTransaction(responses: readonly unknown[]) {
  const queryRaw = vi.fn();
  for (const response of responses) queryRaw.mockResolvedValueOnce(response);
  return { tx: { $queryRaw: queryRaw }, queryRaw };
}

describe("PrismaListeningReviewRepository", () => {
  it("selects the stored optimistic version in the bounded session view projection", async () => {
    const row = {
      id: "session-view",
      state: "IN_REVIEW",
      version: 7,
      creatorUserId: "admin-owner",
      snapshotJson: { safe: true },
      assignments: [{ role: "CONTENT_REVIEWER", reviewerUserId: "admin-a" }],
    };
    const findUnique = vi.fn().mockResolvedValue(row);
    viewPrisma.transaction.mockImplementationOnce(async (callback) => callback({
      listeningReviewSession: { findUnique },
    }));

    const result = await createListeningReviewViewRepository().readSessionForView({ sessionId: row.id });

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: row.id },
      select: {
        id: true,
        state: true,
        version: true,
        creatorUserId: true,
        snapshotJson: true,
        assignments: {
          select: { role: true, reviewerUserId: true },
          orderBy: [{ role: "asc" }, { id: "asc" }],
        },
      },
    });
    expect(result).toEqual(row);
  });

  it("bounds content history with cap+1 and queries evidence only for returned revision IDs", async () => {
    const questionRows = Array.from({ length: 201 }, (_, index) => ({
      id: `question-revision-${index}`, questionId: `question-${index % 8}`, questionHash: "a".repeat(64),
      result: "NEEDS_CHANGES", checklistJson: { LINGUISTICALLY_CORRECT: true }, note: "Ghi chú",
      submittedAt: new Date(1_800_000_000_000 - index),
    }));
    const evidenceRows = Array.from({ length: 1_601 }, (_, index) => ({
      id: `evidence-${index}`, uploadId: `upload-${index}`, questionReviewId: "question-revision-0", deliveryCheckId: null,
      kind: "SCREENSHOT", mimeType: "image/png", byteLength: 12, sha256: "b".repeat(64),
      createdAt: new Date(1_800_000_000_000 - index), retentionStatus: "ACTIVE",
    }));
    const questionFindMany = vi.fn().mockResolvedValue(questionRows);
    const evidenceFindMany = vi.fn().mockResolvedValue(evidenceRows);
    viewPrisma.transaction
      .mockImplementationOnce(async (callback) => callback({ listeningQuestionReview: { findMany: questionFindMany } }))
      .mockImplementationOnce(async (callback) => callback({ listeningEvidenceRef: { findMany: evidenceFindMany } }));
    const repository = createListeningReviewViewRepository();

    const revisions = await repository.listRevisionsForView({ sessionId: "session-view", targetKind: "QUESTION" });
    const revisionIds = revisions.items.map((revision) => revision.id);
    const evidence = await repository.listEvidenceForView({ sessionId: "session-view", targetKind: "QUESTION", revisionIds });

    expect(questionFindMany).toHaveBeenCalledWith({
      where: { sessionId: "session-view" },
      select: {
        id: true, questionId: true, questionHash: true, result: true,
        checklistJson: true, note: true, submittedAt: true,
      },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: 201,
    });
    expect(revisions.items).toHaveLength(200);
    expect(revisions.truncated).toBe(true);
    expect(evidenceFindMany).toHaveBeenCalledWith({
      where: { sessionId: "session-view", questionReviewId: { in: revisionIds } },
      select: {
        id: true, uploadId: true, questionReviewId: true, deliveryCheckId: true,
        kind: true, mimeType: true, byteLength: true, sha256: true,
        createdAt: true, retentionStatus: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 1601,
    });
    expect(evidence.items).toHaveLength(1_600);
    expect(evidence.truncated).toBe(true);
    expect(JSON.stringify([questionFindMany.mock.calls[0], evidenceFindMany.mock.calls[0]])).not.toMatch(/objectPathname|url|reviewerUserId|reviewerDisplayName/);
  });

  it("queries only delivery history for a delivery-role detail projection", async () => {
    const deliveryFindMany = vi.fn().mockResolvedValue([{
      id: "delivery-revision", cellKey: "cell-1", result: "PASS", checklistJson: {}, note: null,
      stale: false, submittedAt: new Date("2026-08-22T00:01:00.000Z"),
    }]);
    viewPrisma.transaction.mockImplementationOnce(async (callback) => callback({
      listeningDeliveryCheck: { findMany: deliveryFindMany },
    }));

    const result = await createListeningReviewViewRepository().listRevisionsForView({
      sessionId: "session-view",
      targetKind: "DELIVERY",
    });

    expect(deliveryFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { sessionId: "session-view" },
      orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
      take: 201,
    }));
    expect(result).toEqual({
      items: [expect.objectContaining({ id: "delivery-revision", targetKind: "DELIVERY" })],
      truncated: false,
    });
  });

  it("locks the current user and the complete bounded session aggregate in deterministic order", async () => {
    const { tx, queryRaw } = queryTransaction([
      [{ id: "admin-a", email: "admin@example.com", role: "ADMIN" }],
      [{
        id: "session-a",
        state: "IN_REVIEW",
        version: 4,
        packId: "phase2-listening-pilot-001",
        packHash: "a".repeat(64),
        gitCommitSha: "b".repeat(40),
        snapshotJson: { safe: true },
        creatorUserId: "admin-a",
        finalizedAt: null,
      }],
      [],
      [],
      [],
      [],
    ]);
    const repository = new PrismaListeningReviewRepository();

    await requireContentAdminInTransaction(tx as never, "admin-a");
    await repository.lockSessionAggregate(tx as never, { sessionId: "session-a" });

    const statements = queryRaw.mock.calls.map(normalizedSql);
    expect(statements).toHaveLength(6);
    expect(statements[0]).toMatch(/^SELECT "id", "email", "role" FROM "User"/);
    expect(statements[1]).toContain('FROM "ListeningReviewSession"');
    expect(statements[2]).toContain('FROM "ListeningReviewAssignment"');
    expect(statements[3]).toContain('FROM "ListeningQuestionReview"');
    expect(statements[4]).toContain('FROM "ListeningDeliveryCheck"');
    expect(statements[5]).toContain('FROM "ListeningEvidenceRef"');
    expect(statements.slice(1).every((statement) => !statement.includes("*"))).toBe(true);
    expect(statements.slice(1).join(" ").toLowerCase()).not.toMatch(/\b(answer|transcript|metadata|options)\b/);
    expect(statements[2]).toContain('ORDER BY "role" ASC, "id" ASC');
    expect(statements[3]).toContain('ORDER BY "questionId" ASC, "revision" ASC, "id" ASC');
    expect(statements[4]).toContain('ORDER BY "cellKey" ASC, "revision" ASC, "id" ASC');
    expect(statements[5]).toContain('ORDER BY "uploadId" ASC, "id" ASC');
    expect(statements.slice(1).every((statement) => statement.endsWith("FOR UPDATE"))).toBe(true);
  });

  it("projects a deterministic cap+1 session list without returning private canonical fields", async () => {
    const rows = Array.from({ length: 51 }, (_, index) => ({
      id: `session-${index}`,
      state: "DRAFT",
      version: 2,
      packId: "phase2-listening-pilot-001",
      packHash: "a".repeat(64),
      gitCommitSha: "b".repeat(40),
      creatorUserId: "admin-a",
      finalizedAt: null,
      createdAt: new Date("2026-08-21T00:00:00.000Z"),
      updatedAt: new Date("2026-08-22T00:00:00.000Z"),
      assignments: [{ role: "CONTENT_REVIEWER", reviewerCode: "CONTENT_01" }],
    }));
    const findMany = vi.fn().mockResolvedValue(rows);
    const tx = { listeningReviewSession: { findMany } };
    const repository = new PrismaListeningReviewRepository();

    const result = await repository.listSessions(tx as never);

    expect(findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        state: true,
        version: true,
        packId: true,
        packHash: true,
        gitCommitSha: true,
        creatorUserId: true,
        finalizedAt: true,
        createdAt: true,
        updatedAt: true,
        assignments: {
          select: { role: true, reviewerCode: true },
          orderBy: [{ role: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: 51,
    });
    expect(result.items).toHaveLength(50);
    expect(result.items[0]).toEqual(expect.objectContaining({ id: "session-0", updatedAt: "2026-08-22T00:00:00.000Z" }));
    expect(result.truncated).toBe(true);
    expect(JSON.stringify(findMany.mock.calls[0])).not.toMatch(/answer|transcript|metadata|options/i);
  });

  it("uses the actor compound key and projects the complete bounded idempotency identity", async () => {
    const findUnique = vi.fn()
      .mockResolvedValueOnce({
        status: "COMPLETED",
        action: "SUBMIT_QUESTION_REVIEW",
        sessionId: "session-a",
        requestDigest: "a".repeat(64),
        resultJson: { revision: 3 },
      })
      .mockResolvedValueOnce({
        status: "RESERVED",
        action: "CREATE_SESSION",
        sessionId: null,
        requestDigest: "b".repeat(64),
        resultJson: null,
      });
    const tx = { listeningReviewIdempotency: { findUnique } };
    const repository = new PrismaListeningReviewRepository();

    await expect(repository.findIdempotency(tx as never, {
      actorUserId: "admin-a",
      idempotencyKey: "key-a",
    })).resolves.toEqual({
      status: "COMPLETED",
      action: "SUBMIT_QUESTION_REVIEW",
      sessionId: "session-a",
      requestDigest: "a".repeat(64),
      resultJson: { revision: 3 },
    });
    await expect(repository.findIdempotency(tx as never, {
      actorUserId: "admin-a",
      idempotencyKey: "key-b",
    })).resolves.toBeNull();

    expect(findUnique).toHaveBeenNthCalledWith(1, {
      where: { actorUserId_idempotencyKey: { actorUserId: "admin-a", idempotencyKey: "key-a" } },
      select: {
        status: true,
        action: true,
        sessionId: true,
        requestDigest: true,
        resultJson: true,
      },
    });
  });

  it.each([
    ["blank action", { action: "", sessionId: "session-a" }],
    ["over-bound action", { action: "A".repeat(81), sessionId: "session-a" }],
    ["blank non-null session", { action: "CREATE_SESSION", sessionId: "" }],
    ["over-bound non-null session", { action: "CREATE_SESSION", sessionId: "S".repeat(129) }],
  ])("rejects a completed row with %s instead of exposing an ambiguous replay identity", async (_label, identity) => {
    const findUnique = vi.fn().mockResolvedValue({
      status: "COMPLETED",
      ...identity,
      requestDigest: "a".repeat(64),
      resultJson: { ok: true },
    });
    const repository = new PrismaListeningReviewRepository();

    await expect(repository.findIdempotency({ listeningReviewIdempotency: { findUnique } } as never, {
      actorUserId: "admin-a",
      idempotencyKey: "key-a",
    })).rejects.toThrow("Invalid stored Listening review idempotency identity.");
  });

  it("reserves and completes idempotency through the supplied transaction with bounded result JSON", async () => {
    const create = vi.fn().mockResolvedValue({ id: "idem-a" });
    const update = vi.fn().mockResolvedValue({ id: "idem-a" });
    const tx = { listeningReviewIdempotency: { create, update } };
    const repository = new PrismaListeningReviewRepository();

    await repository.reserveIdempotency(tx as never, {
      actorUserId: "admin-a",
      action: "SUBMIT_QUESTION_REVIEW",
      sessionId: "session-a",
      idempotencyKey: "key-a",
      requestDigest: "a".repeat(64),
    });
    await repository.completeIdempotency(tx as never, {
      actorUserId: "admin-a",
      idempotencyKey: "key-a",
      resultJson: { revision: 3 },
    });

    expect(create).toHaveBeenCalledWith({ data: {
      actorUserId: "admin-a",
      action: "SUBMIT_QUESTION_REVIEW",
      sessionId: "session-a",
      idempotencyKey: "key-a",
      requestDigest: "a".repeat(64),
    } });
    expect(update).toHaveBeenCalledWith({
      where: { actorUserId_idempotencyKey: { actorUserId: "admin-a", idempotencyKey: "key-a" } },
      data: { status: "COMPLETED", resultJson: { revision: 3 }, completedAt: expect.any(Date) },
      select: { id: true },
    });
  });

  it("locks only exact unconsumed, unexpired verified uploads for the same actor and target", async () => {
    const verifiedAt = new Date("2026-08-22T00:00:00.000Z");
    const { tx, queryRaw } = queryTransaction([[{
      id: "upload-a",
      verifiedKind: "SCREENSHOT",
      objectPathname: "private/evidence/a.png",
      verifiedMimeType: "image/png",
      verifiedByteLength: 123,
      verifiedSha256: "a".repeat(64),
      uploaderUserId: "admin-a",
      verifiedAt,
    }]]);
    const repository = new PrismaListeningReviewRepository();

    const rows = await repository.lockVerifiedUploadsForSubmission(tx as never, {
      sessionId: "session-a",
      actorUserId: "admin-a",
      targetKind: "QUESTION",
      targetKey: "question-a",
      uploadIds: ["upload-b", "upload-a"],
    });

    const statement = normalizedSql(queryRaw.mock.calls[0]);
    expect(statement).toContain('FROM "ListeningEvidenceUpload" AS upload');
    expect(statement).toContain('LEFT JOIN "ListeningEvidenceRef" AS ref ON ref."uploadId" = upload."id"');
    expect(statement).toContain('upload."sessionId" = ?');
    expect(statement).toContain('upload."uploaderUserId" = ?');
    expect(statement).toContain('upload."targetQuestionId" = ?');
    expect(statement).toContain('upload."targetCellKey" IS NULL');
    expect(statement).toContain("upload.\"status\" = 'VERIFIED'");
    expect(statement).toContain('upload."expiresAt" > CURRENT_TIMESTAMP');
    expect(statement).toContain('ref."id" IS NULL');
    expect(statement).toContain('ORDER BY upload."id" ASC');
    expect(statement).toContain("FOR UPDATE OF upload");
    expect(queryValues(queryRaw.mock.calls[0])).toContain("upload-a");
    expect(queryValues(queryRaw.mock.calls[0])).toContain("upload-b");
    expect(rows).toEqual([{
      id: "upload-a",
      kind: "SCREENSHOT",
      objectPathname: "private/evidence/a.png",
      mimeType: "image/png",
      byteLength: 123,
      sha256: "a".repeat(64),
      uploaderUserId: "admin-a",
    }]);
  });

  it("uses explicit selects when reading the current reviewer identity", async () => {
    const findUnique = vi.fn().mockResolvedValue({
      id: "admin-a",
      email: "admin@example.com",
      role: "ADMIN",
      displayName: "Admin A",
    });
    const tx = { user: { findUnique } };
    const repository = new PrismaListeningReviewRepository();

    await expect(repository.getUserIdentity(tx as never, { userId: "admin-a" })).resolves.toEqual({
      id: "admin-a",
      email: "admin@example.com",
      role: "ADMIN",
      displayName: "Admin A",
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "admin-a" },
      select: { id: true, email: true, role: true, displayName: true },
    });
  });
});
