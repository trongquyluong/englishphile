import type { Prisma } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const boundary = vi.hoisted(() => ({
  allowNativeLoad: false,
  events: [] as string[],
  requireAdmin: vi.fn(),
  getView: vi.fn(),
  query: vi.fn(),
  transaction: vi.fn(),
  createUpload: vi.fn(),
  findIdempotency: vi.fn(),
  reserveIdempotency: vi.fn(),
  completeIdempotency: vi.fn(),
  blobRead: vi.fn(),
  blobDelete: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("node:module", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:module")>();
  return {
    ...original,
    createRequire: (filename: string | URL) => {
      const require = original.createRequire(filename);
      return (id: string) => {
        if (id === "sharp") {
          boundary.events.push("native-load");
          if (!boundary.allowNativeLoad) throw new Error("Native evidence dependency evaluated during detail render");
        }
        return require(id);
      };
    },
  };
});
vi.mock("@vercel/blob", () => {
  boundary.events.push("blob-module-load");
  return { get: boundary.blobRead, del: boundary.blobDelete };
});
vi.mock("@/lib/auth/session", () => ({ requireAdmin: boundary.requireAdmin }));
vi.mock("@/lib/listening-review/view", () => ({ getListeningReviewSessionView: boundary.getView }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: boundary.transaction } }));
// The client desk is an RSC leaf; render the actual server page without evaluating client actions.
vi.mock("@/components/admin/listening-review/ListeningReviewDesk", () => ({ ListeningReviewDesk: () => null }));

const INPUT = {
  sessionId: "synthetic-session",
  targetKind: "QUESTION" as const,
  targetKey: "synthetic-question",
  evidenceKind: "TEXT_LOG" as const,
  declaredMimeType: "text/plain" as const,
  idempotencyKey: "synthetic-intent-key",
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
  vi.stubEnv("OWNER_EMAIL", "");
  vi.spyOn(console, "info").mockImplementation(() => {});
  boundary.allowNativeLoad = false;
  boundary.events.length = 0;
  boundary.requireAdmin.mockImplementation(async () => {
    boundary.events.push("admin");
    return { id: "synthetic-admin", role: "ADMIN" };
  });
  boundary.getView.mockResolvedValue({
    kind: "SUMMARY_ONLY", sessionId: INPUT.sessionId, state: "DRAFT", version: 1, canManageLifecycle: true,
  });
  boundary.blobRead.mockImplementation(() => { throw new Error("Unexpected provider read"); });
  boundary.blobDelete.mockImplementation(() => { throw new Error("Unexpected provider delete"); });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Listening detail page evidence dependency boundary", () => {
  it("evaluates and renders the server page without loading native evidence or Blob dependencies", async () => {
    const pageModule = await import("@/app/admin/listening-review/[sessionId]/page");
    const page = await pageModule.default({
      params: Promise.resolve({ sessionId: INPUT.sessionId }),
      searchParams: Promise.resolve({}),
    });

    expect(renderToStaticMarkup(page).includes("Phiên duyệt bằng chứng")).toBe(true);
    expect(boundary.events).toEqual(["admin"]);
    expect(boundary.getView.mock.calls.length).toBe(1);
    expect(boundary.transaction.mock.calls.length).toBe(0);
  });

  it("loads the existing evidence service only on invocation and creates an intent through its real repositories", async () => {
    const pageModule = await import("@/app/admin/listening-review/[sessionId]/page");
    expect(boundary.events).toEqual([]);
    boundary.allowNativeLoad = true;
    const transaction = {
      $queryRaw: boundary.query,
      listeningEvidenceUpload: { create: boundary.createUpload },
      listeningReviewIdempotency: {
        findUnique: boundary.findIdempotency,
        create: boundary.reserveIdempotency,
        update: boundary.completeIdempotency,
      },
    };
    boundary.transaction.mockImplementation(async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>) => {
      boundary.events.push("transaction");
      return callback(transaction as unknown as Prisma.TransactionClient);
    });
    boundary.query.mockImplementation(async (sql: TemplateStringsArray) => {
      const query = sql.join("?");
      if (query.includes('FROM "User"')) {
        return [{ id: "synthetic-admin", role: "ADMIN", email: "synthetic@example.invalid" }];
      }
      if (query.includes('FROM "ListeningReviewSession"')) {
        return [{
          id: INPUT.sessionId, state: "IN_REVIEW", version: 1,
          packId: "synthetic-pack", packHash: "a".repeat(64), gitCommitSha: "b".repeat(40),
          snapshotJson: { questions: [{ questionId: INPUT.targetKey }] },
          creatorUserId: "synthetic-admin", finalizedAt: null,
        }];
      }
      if (query.includes('FROM "ListeningReviewAssignment"')) {
        return [{ id: "synthetic-assignment", role: "CONTENT_REVIEWER", reviewerUserId: "synthetic-admin", reviewerCode: "CONTENT_01" }];
      }
      return [];
    });
    boundary.findIdempotency.mockResolvedValue(null);
    boundary.createUpload.mockResolvedValue({ id: "synthetic-row" });
    boundary.reserveIdempotency.mockResolvedValue({ id: "synthetic-row" });
    boundary.completeIdempotency.mockResolvedValue({ id: "synthetic-row" });

    const intent = await pageModule.createListeningEvidenceUploadIntentAction(INPUT);

    expect(boundary.events[0]).toBe("admin");
    expect(boundary.events.filter((event) => event === "native-load").length).toBe(1);
    expect(boundary.events.filter((event) => event === "blob-module-load").length).toBe(1);
    expect(boundary.events.at(-1)).toBe("transaction");
    expect(intent.acceptedMimeType).toBe("text/plain");
    expect(intent.maxBytes).toBe(5 * 1024 * 1024);
    expect(intent.pathname === `listening-review/${INPUT.sessionId}/${intent.uploadId}.txt`).toBe(true);
    expect(Object.keys(intent).sort()).toEqual(["acceptedMimeType", "expiresAt", "maxBytes", "pathname", "uploadId"]);
    const upload = boundary.createUpload.mock.calls[0]?.[0]?.data;
    expect(upload?.objectPathname === intent.pathname).toBe(true);
    expect(upload?.uploaderUserId === "synthetic-admin").toBe(true);
    expect(upload?.targetQuestionId === INPUT.targetKey).toBe(true);
    expect(upload?.status).toBe("PENDING");
    expect(boundary.reserveIdempotency.mock.calls.length).toBe(1);
    expect(boundary.completeIdempotency.mock.calls[0]?.[0]?.data?.status).toBe("COMPLETED");
    expect(boundary.blobRead.mock.calls.length + boundary.blobDelete.mock.calls.length).toBe(0);
  });
});
