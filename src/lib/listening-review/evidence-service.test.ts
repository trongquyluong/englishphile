import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { Prisma } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { EVIDENCE_LIMIT_BYTES } from "@/lib/listening-review/evidence-policy";
import type { PrivateEvidenceStore } from "@/lib/listening-review/evidence-store";
import type {
  ListeningReviewRepository,
  LockedListeningReviewSession,
  StoredIdempotencyResult,
} from "@/lib/listening-review/repository";
import {
  ListeningEvidenceService,
  ListeningEvidenceServiceError,
  type ListeningEvidenceLifecycleRepository,
  type RetentionLifecycleRow,
  type StoredEvidenceUpload,
} from "@/lib/listening-review/evidence-service";
import type { CanonicalListeningSnapshot } from "@/lib/listening-review/types";

const NOW = new Date("2026-08-22T12:00:00.000Z");
const SESSION_ID = "session-a";
const CONTENT_ID = "content-admin";
const DELIVERY_ID = "delivery-admin";
const QUESTION_ID = "question-1";
const DELIVERY_CELL = "asset-01|mcq|practice|chrome|windows|desktop|physical|none";
const UPLOAD_ID = "upload-opaque-a";
const PATHNAME = `listening-review/${SESSION_ID}/${UPLOAD_ID}.txt`;
const TEXT_BYTES = new TextEncoder().encode("safe log\n");
const TEXT_SHA = createHash("sha256").update(TEXT_BYTES).digest("hex");

const snapshot: CanonicalListeningSnapshot = {
  contractVersion: 1,
  packId: "phase2-listening-pilot-001",
  gitCommitSha: "a".repeat(40),
  packHash: "b".repeat(64),
  questions: Array.from({ length: 8 }, (_, index) => ({
    questionId: `question-${index + 1}`,
    problemSlug: index < 4 ? "problem-mcq" : "problem-short",
    orderIndex: index,
    type: index < 4 ? "LISTENING_MCQ" as const : "LISTENING_SHORT_ANSWER" as const,
    assetRef: index < 4
      ? "phase2-listening-pilot-001:voa-asset-01"
      : "phase2-listening-pilot-001:voa-asset-02",
    questionHash: (index + 1).toString(16).repeat(64).slice(0, 64),
  })),
};

function aggregate(overrides: Partial<LockedListeningReviewSession> = {}): LockedListeningReviewSession {
  return {
    id: SESSION_ID,
    state: "IN_REVIEW",
    version: 3,
    packId: snapshot.packId,
    packHash: snapshot.packHash,
    gitCommitSha: snapshot.gitCommitSha,
    snapshotJson: snapshot as unknown as Prisma.JsonValue,
    creatorUserId: "creator-admin",
    finalizedAt: null,
    assignments: [
      { id: "assignment-content", role: "CONTENT_REVIEWER", reviewerUserId: CONTENT_ID, reviewerCode: "CONTENT_01" },
      { id: "assignment-delivery", role: "DELIVERY_REVIEWER", reviewerUserId: DELIVERY_ID, reviewerCode: "DELIVERY_01" },
    ],
    questionReviews: [],
    deliveryChecks: [],
    evidenceRefs: [],
    ...overrides,
  };
}

function intent(overrides: Record<string, unknown> = {}) {
  return {
    actorUserId: CONTENT_ID,
    sessionId: SESSION_ID,
    targetKind: "QUESTION" as const,
    targetKey: QUESTION_ID,
    evidenceKind: "TEXT_LOG" as const,
    declaredMimeType: "text/plain" as const,
    idempotencyKey: "intent-key-a",
    fileName: "../../provider-url-secret.txt",
    ...overrides,
  };
}

function storedUpload(overrides: Partial<StoredEvidenceUpload> = {}): StoredEvidenceUpload {
  return {
    id: UPLOAD_ID,
    sessionId: SESSION_ID,
    targetQuestionId: QUESTION_ID,
    targetCellKey: null,
    objectPathname: PATHNAME,
    expectedKind: "TEXT_LOG",
    expectedMimeType: "text/plain",
    maxBytes: EVIDENCE_LIMIT_BYTES.TEXT_LOG,
    uploaderUserId: CONTENT_ID,
    expiresAt: new Date("2026-08-22T12:10:00.000Z"),
    status: "PENDING",
    verifiedKind: null,
    verifiedMimeType: null,
    verifiedByteLength: null,
    verifiedSha256: null,
    verifiedAt: null,
    readyDeclaredMimeType: null,
    readyDeclaredByteLength: null,
    readyAt: null,
    retentionStatus: "ACTIVE",
    createdAt: NOW,
    ...overrides,
  };
}

function readyUpload(overrides: Partial<StoredEvidenceUpload> = {}): StoredEvidenceUpload {
  return storedUpload({
    status: "READY_FOR_VERIFICATION",
    readyDeclaredMimeType: "text/plain",
    readyDeclaredByteLength: TEXT_BYTES.byteLength,
    readyAt: NOW,
    ...overrides,
  });
}

function repositoryDouble(session = aggregate()) {
  const idempotency = new Map<string, StoredIdempotencyResult>();
  const reserved = new Map<string, Omit<StoredIdempotencyResult, "status" | "resultJson">>();
  return {
    listSessions: vi.fn().mockResolvedValue([]),
    findIdempotency: vi.fn(async (_tx, input: { actorUserId: string; idempotencyKey: string }) => (
      idempotency.get(`${input.actorUserId}:${input.idempotencyKey}`) ?? null
    )),
    reserveIdempotency: vi.fn(async (_tx, input) => {
      reserved.set(`${input.actorUserId}:${input.idempotencyKey}`, input);
    }),
    completeIdempotency: vi.fn(async (_tx, input) => {
      const key = `${input.actorUserId}:${input.idempotencyKey}`;
      const row = reserved.get(key);
      if (!row) throw new Error("missing reservation");
      idempotency.set(key, { ...row, status: "COMPLETED", resultJson: input.resultJson });
    }),
    createSessionRecord: vi.fn(),
    lockSessionAggregate: vi.fn().mockResolvedValue(session),
    getUserIdentity: vi.fn(),
    upsertAssignment: vi.fn(),
    transitionSessionState: vi.fn(),
    createQuestionReview: vi.fn(),
    createDeliveryCheck: vi.fn(),
    lockVerifiedUploadsForSubmission: vi.fn(),
    createEvidenceRefs: vi.fn(),
    incrementSessionVersion: vi.fn(),
  } as unknown as ListeningReviewRepository;
}

function lifecycleDouble(initialUpload: StoredEvidenceUpload | null = null) {
  let upload = initialUpload;
  let uploadParentOverride: { configured: boolean; value: { sessionId: string } | null } = {
    configured: false,
    value: null,
  };
  let readEvidence: Awaited<ReturnType<ListeningEvidenceLifecycleRepository["findEvidenceForRead"]>> = null;
  let retentionRows: RetentionLifecycleRow[] = [];
  const lifecycle = {
    createUpload: vi.fn(async (_tx, input: StoredEvidenceUpload) => {
      upload = { ...input };
    }),
    findUploadParent: vi.fn(async (_tx, input: { uploadId: string }) => (
      uploadParentOverride.configured
        ? uploadParentOverride.value
        : upload?.id === input.uploadId ? { sessionId: upload.sessionId } : null
    )),
    lockUpload: vi.fn(async (_tx, input: { uploadId: string }) => (
      upload?.id === input.uploadId ? { ...upload } : null
    )),
    transitionCompletedCallback: vi.fn(async (_tx, input) => {
      if (!upload
        || upload.id !== input.uploadId
        || upload.objectPathname !== input.pathname
        || upload.expectedMimeType !== input.declaredMimeType
        || input.declaredByteLength < 1
        || input.declaredByteLength > upload.maxBytes) return "INVALID" as const;
      if (upload.status === "READY_FOR_VERIFICATION"
        && upload.readyDeclaredMimeType === input.declaredMimeType
        && upload.readyDeclaredByteLength === input.declaredByteLength
        && upload.readyAt !== null) return "REPLAY" as const;
      if (upload.status !== "PENDING") return "INVALID" as const;
      if (upload.expiresAt.valueOf() <= input.now.valueOf()) return "EXPIRED" as const;
      upload = {
        ...upload,
        status: "READY_FOR_VERIFICATION",
        readyDeclaredMimeType: input.declaredMimeType,
        readyDeclaredByteLength: input.declaredByteLength,
        readyAt: input.now,
      };
      return "READY" as const;
    }),
    updateUploadFromStatus: vi.fn(async (_tx, input) => {
      if (!upload || upload.id !== input.uploadId || upload.status !== input.expectedStatus) return false;
      upload = { ...upload, ...input.changes };
      return true;
    }),
    findEvidenceForRead: vi.fn(async () => readEvidence),
    listRetentionRows: vi.fn(async () => retentionRows.map((row) => ({ ...row }))),
  } satisfies ListeningEvidenceLifecycleRepository;
  return {
    lifecycle,
    get upload() { return upload; },
    setUpload(value: StoredEvidenceUpload | null) { upload = value; },
    setUploadParent(value: { sessionId: string } | null) {
      uploadParentOverride = { configured: true, value };
    },
    setReadEvidence(value: typeof readEvidence) { readEvidence = value; },
    setRetentionRows(value: RetentionLifecycleRow[]) { retentionRows = value; },
  };
}

function privateStore() {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const store = {
    read: vi.fn(async ({ pathname }: { pathname: string; useCache: false }) => {
      const object = objects.get(pathname);
      if (!object) return null;
      const bytes = object.bytes.slice();
      return {
        stream: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        contentType: object.contentType,
        size: bytes.byteLength,
      };
    }),
    delete: vi.fn(async () => undefined),
  } satisfies PrivateEvidenceStore;
  return { store, objects };
}

function harness(options: {
  session?: LockedListeningReviewSession;
  upload?: StoredEvidenceUpload | null;
  now?: Date;
} = {}) {
  const events: string[] = [];
  const repository = repositoryDouble(options.session ?? aggregate());
  const lifecycleState = lifecycleDouble(options.upload ?? null);
  const blob = privateStore();
  const tx = { marker: "same-transaction" };
  let transactionTail = Promise.resolve();
  const prisma = {
    $transaction: vi.fn(async (callback: (value: unknown) => Promise<unknown>) => {
      const previous = transactionTail;
      let release!: () => void;
      transactionTail = new Promise<void>((resolve) => { release = resolve; });
      await previous;
      try {
        return await callback(tx);
      } finally {
        release();
      }
    }),
  };
  const requireFeature = vi.fn(() => { events.push("feature"); });
  const authorizeAdmin = vi.fn(async (_tx, actorUserId: string) => {
    events.push(`auth:${actorUserId}`);
    return { id: actorUserId };
  });
  vi.mocked(repository.lockSessionAggregate).mockImplementation(async () => {
    events.push("session");
    return options.session ?? aggregate();
  });
  vi.mocked(lifecycleState.lifecycle.createUpload).mockImplementation(async (_tx, input) => {
    events.push("create");
    lifecycleState.setUpload({ ...input });
  });
  const parentImplementation = vi.mocked(lifecycleState.lifecycle.findUploadParent).getMockImplementation() as (
    ...args: Parameters<ListeningEvidenceLifecycleRepository["findUploadParent"]>
  ) => ReturnType<ListeningEvidenceLifecycleRepository["findUploadParent"]>;
  vi.mocked(lifecycleState.lifecycle.findUploadParent).mockImplementation(async (...args) => {
    events.push("parent-lookup");
    return parentImplementation!(...args);
  });
  const callbackImplementation = vi.mocked(lifecycleState.lifecycle.transitionCompletedCallback).getMockImplementation() as (
    ...args: Parameters<ListeningEvidenceLifecycleRepository["transitionCompletedCallback"]>
  ) => ReturnType<ListeningEvidenceLifecycleRepository["transitionCompletedCallback"]>;
  vi.mocked(lifecycleState.lifecycle.transitionCompletedCallback).mockImplementation(async (...args) => {
    events.push("callback-ready");
    return callbackImplementation!(...args);
  });
  vi.mocked(lifecycleState.lifecycle.lockUpload).mockImplementation(async (_tx, input) => {
    events.push("upload");
    const upload = lifecycleState.upload;
    return upload?.id === input.uploadId ? { ...upload } : null;
  });
  const updateImplementation = vi.mocked(lifecycleState.lifecycle.updateUploadFromStatus).getMockImplementation() as (
    ...args: Parameters<ListeningEvidenceLifecycleRepository["updateUploadFromStatus"]>
  ) => ReturnType<ListeningEvidenceLifecycleRepository["updateUploadFromStatus"]>;
  vi.mocked(lifecycleState.lifecycle.updateUploadFromStatus).mockImplementation(async (...args) => {
    events.push("update");
    return updateImplementation!(...args);
  });
  const readImplementation = vi.mocked(blob.store.read).getMockImplementation() as (
    ...args: Parameters<PrivateEvidenceStore["read"]>
  ) => ReturnType<PrivateEvidenceStore["read"]>;
  vi.mocked(blob.store.read).mockImplementation(async (...args) => {
    events.push("blob-read");
    return readImplementation!(...args);
  });
  const service = new ListeningEvidenceService({
    prisma: prisma as never,
    repository,
    lifecycleRepository: lifecycleState.lifecycle,
    store: blob.store,
    authorizeAdmin: authorizeAdmin as never,
    requireFeature,
    createUploadId: () => UPLOAD_ID,
    now: () => options.now ?? NOW,
  });
  return { service, repository, lifecycleState, blob, events, authorizeAdmin, requireFeature, prisma, tx };
}

describe("Listening evidence lifecycle service", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("checks feature, admin authorization, and exact assigned role before issuing an opaque intent", async () => {
    const context = harness();

    const result = await context.service.createUploadIntent(intent());

    expect(context.events).toEqual(["feature", `auth:${CONTENT_ID}`, "session", "create"]);
    expect(result).toEqual({
      uploadId: UPLOAD_ID,
      pathname: PATHNAME,
      clientPayload: { uploadId: UPLOAD_ID },
      expiresAt: "2026-08-22T12:10:00.000Z",
      acceptedMimeType: "text/plain",
      maxBytes: EVIDENCE_LIMIT_BYTES.TEXT_LOG,
    });
    expect(JSON.stringify(result)).not.toContain("provider-url-secret");
    expect(context.lifecycleState.upload?.objectPathname).toBe(PATHNAME);
  });

  it("denies an unassigned target before creating an upload", async () => {
    const context = harness();

    await expect(context.service.createUploadIntent(intent({
      targetKind: "DELIVERY",
      targetKey: DELIVERY_CELL,
    }))).rejects.toMatchObject({ code: "EVIDENCE_UPLOAD_DENIED" });

    expect(context.lifecycleState.lifecycle.createUpload).not.toHaveBeenCalled();
  });

  it("fails closed before authorization when the feature is unavailable", async () => {
    const context = harness();
    context.requireFeature.mockImplementation(() => { throw new Error("flag off"); });

    await expect(context.service.createUploadIntent(intent())).rejects.toBeInstanceOf(ListeningEvidenceServiceError);
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.lifecycleState.lifecycle.createUpload).not.toHaveBeenCalled();
  });

  it("replays the same unexpired intent idempotently without a second upload row", async () => {
    const context = harness();
    const first = await context.service.createUploadIntent(intent());
    const second = await context.service.createUploadIntent(intent());

    expect(second).toEqual(first);
    expect(context.lifecycleState.lifecycle.createUpload).toHaveBeenCalledTimes(1);
  });

  it("rejects an expired idempotent intent instead of issuing a replacement", async () => {
    let current = NOW;
    const context = harness();
    const service = new ListeningEvidenceService({
      prisma: context.prisma as never,
      repository: context.repository,
      lifecycleRepository: context.lifecycleState.lifecycle,
      store: context.blob.store,
      authorizeAdmin: context.authorizeAdmin as never,
      requireFeature: context.requireFeature,
      createUploadId: () => UPLOAD_ID,
      now: () => current,
    });
    await service.createUploadIntent(intent());
    current = new Date("2026-08-22T12:10:00.001Z");

    await expect(service.createUploadIntent(intent())).rejects.toMatchObject({ code: "EVIDENCE_UPLOAD_EXPIRED" });
    expect(context.lifecycleState.lifecycle.createUpload).toHaveBeenCalledTimes(1);
  });

  it("authorizes only the original uploader and returns exact pathname/MIME/byte/expiry constraints", async () => {
    const context = harness({ upload: storedUpload() });

    const result = await context.service.authorizeClientUpload({ actorUserId: CONTENT_ID, uploadId: UPLOAD_ID });

    expect(context.events).toEqual([
      "feature", `auth:${CONTENT_ID}`, "parent-lookup", "session", "upload",
    ]);
    expect(result).toEqual({
      uploadId: UPLOAD_ID,
      pathname: PATHNAME,
      clientPayload: { uploadId: UPLOAD_ID },
      expiresAt: "2026-08-22T12:10:00.000Z",
      acceptedMimeType: "text/plain",
      maxBytes: EVIDENCE_LIMIT_BYTES.TEXT_LOG,
    });
    expect(new Date(result.expiresAt).valueOf() - NOW.valueOf()).toBeLessThanOrEqual(10 * 60 * 1000);
    await expect(context.service.authorizeClientUpload({ actorUserId: "foreign-admin", uploadId: UPLOAD_ID }))
      .rejects.toMatchObject({ code: "EVIDENCE_UPLOAD_DENIED" });
  });

  it("revalidates the locked upload relationship after the non-locking parent lookup", async () => {
    const context = harness({
      upload: storedUpload({ sessionId: "moved-session" }),
    });
    context.lifecycleState.setUploadParent({ sessionId: SESSION_ID });

    await expect(context.service.authorizeClientUpload({
      actorUserId: CONTENT_ID,
      uploadId: UPLOAD_ID,
    })).rejects.toMatchObject({ code: "EVIDENCE_UPLOAD_DENIED" });
    expect(context.events).toEqual([
      "feature", `auth:${CONTENT_ID}`, "parent-lookup", "session", "upload",
    ]);
  });

  it("never locks an upload when its non-locking parent lookup cannot resolve a session", async () => {
    const context = harness({ upload: storedUpload() });
    context.lifecycleState.setUploadParent(null);

    await expect(context.service.authorizeClientUpload({
      actorUserId: CONTENT_ID,
      uploadId: UPLOAD_ID,
    })).rejects.toMatchObject({ code: "EVIDENCE_UPLOAD_DENIED" });
    expect(context.events).toEqual(["feature", `auth:${CONTENT_ID}`, "parent-lookup"]);
    expect(context.repository.lockSessionAggregate).not.toHaveBeenCalled();
    expect(context.lifecycleState.lifecycle.lockUpload).not.toHaveBeenCalled();
  });

  it("rejects substituted callback pathnames before reading Blob", async () => {
    const context = harness({ upload: storedUpload() });

    await expect(context.service.verifyCompletedUpload({
      uploadId: UPLOAD_ID,
      pathname: "listening-review/session-a/substituted.txt",
      declaredMimeType: "text/plain",
      declaredByteLength: TEXT_BYTES.byteLength,
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_INVALID" });
    expect(context.events).toEqual(["feature", "callback-ready"]);
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.repository.lockSessionAggregate).not.toHaveBeenCalled();
    expect(context.blob.store.read).not.toHaveBeenCalled();
    expect(context.lifecycleState.upload?.status).toBe("PENDING");
  });

  it("lets a signature-verified callback only transition its exact prior intent to READY_FOR_VERIFICATION", async () => {
    const context = harness({ upload: storedUpload() });

    await expect(context.service.verifyCompletedUpload({
      uploadId: UPLOAD_ID,
      pathname: PATHNAME,
      declaredMimeType: "text/plain",
      declaredByteLength: TEXT_BYTES.byteLength,
    })).resolves.toEqual({ kind: "READY_FOR_VERIFICATION", uploadId: UPLOAD_ID });

    expect(context.events).toEqual(["feature", "callback-ready"]);
    expect(context.lifecycleState.upload).toMatchObject({
      status: "READY_FOR_VERIFICATION",
      readyDeclaredMimeType: "text/plain",
      readyDeclaredByteLength: TEXT_BYTES.byteLength,
      readyAt: NOW,
    });
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.repository.lockSessionAggregate).not.toHaveBeenCalled();
    expect(context.lifecycleState.lifecycle.lockUpload).not.toHaveBeenCalled();
    expect(context.blob.store.read).not.toHaveBeenCalled();
    expect(context.repository.createEvidenceRefs).not.toHaveBeenCalled();
    expect(context.repository.createQuestionReview).not.toHaveBeenCalled();
    expect(context.repository.createDeliveryCheck).not.toHaveBeenCalled();
  });

  it("replays the same exact callback without reading Blob or private assignment data", async () => {
    const context = harness({ upload: readyUpload() });

    await expect(context.service.verifyCompletedUpload({
      uploadId: UPLOAD_ID,
      pathname: PATHNAME,
      declaredMimeType: "text/plain",
      declaredByteLength: TEXT_BYTES.byteLength,
    })).resolves.toEqual({ kind: "READY_FOR_VERIFICATION", uploadId: UPLOAD_ID });
    expect(context.events).toEqual(["feature", "callback-ready"]);
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.repository.lockSessionAggregate).not.toHaveBeenCalled();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("rejects callback payloads with extra actor or private-context fields", async () => {
    const context = harness({ upload: storedUpload() });

    await expect(context.service.verifyCompletedUpload({
      uploadId: UPLOAD_ID,
      pathname: PATHNAME,
      declaredMimeType: "text/plain",
      declaredByteLength: TEXT_BYTES.byteLength,
      actorUserId: CONTENT_ID,
    } as Parameters<ListeningEvidenceService["verifyCompletedUpload"]>[0])).resolves.toEqual({
      kind: "REJECTED",
      code: "EVIDENCE_UPLOAD_INVALID",
    });
    expect(context.lifecycleState.lifecycle.transitionCompletedCallback).not.toHaveBeenCalled();
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.repository.lockSessionAggregate).not.toHaveBeenCalled();
  });

  it("revalidates the authenticated actor and current exact assignment before server reread", async () => {
    const context = harness({
      upload: readyUpload(),
      session: aggregate({ assignments: [] }),
    });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });

    await expect(context.service.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_DENIED" });
    expect(context.authorizeAdmin).toHaveBeenCalledWith(context.tx, CONTENT_ID);
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("locks actor, session, then upload in canonical order around the private reread and conditional update", async () => {
    const context = harness({ upload: readyUpload() });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });
    context.events.length = 0;

    const result = await context.service.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
    });

    expect(context.blob.store.read).toHaveBeenCalledWith({ pathname: PATHNAME, useCache: false });
    expect(result).toEqual({ kind: "VERIFIED", uploadId: UPLOAD_ID });
    expect(context.events).toEqual([
      "feature", `auth:${CONTENT_ID}`, "session", "upload", "blob-read",
      `auth:${CONTENT_ID}`, "session", "upload", "update",
    ]);
    expect(context.lifecycleState.upload).toMatchObject({
      status: "VERIFIED",
      verifiedKind: "TEXT_LOG",
      verifiedMimeType: "text/plain",
      verifiedByteLength: TEXT_BYTES.byteLength,
      verifiedSha256: TEXT_SHA,
      verifiedAt: NOW,
    });
    expect(context.repository.createEvidenceRefs).not.toHaveBeenCalled();
    expect(context.repository.createQuestionReview).not.toHaveBeenCalled();
    expect(context.repository.createDeliveryCheck).not.toHaveBeenCalled();
  });

  it("settles concurrent authenticated verification attempts idempotently with one conditional update", async () => {
    const context = harness({ upload: readyUpload() });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });
    const verification = {
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
    };

    await expect(Promise.all([
      context.service.verifyAuthorizedUpload(verification),
      context.service.verifyAuthorizedUpload(verification),
    ])).resolves.toEqual([
      { kind: "VERIFIED", uploadId: UPLOAD_ID },
      { kind: "VERIFIED", uploadId: UPLOAD_ID },
    ]);
    expect(context.lifecycleState.lifecycle.updateUploadFromStatus).toHaveBeenCalledTimes(1);
    expect(context.lifecycleState.upload?.status).toBe("VERIFIED");
    expect(context.repository.createEvidenceRefs).not.toHaveBeenCalled();
  });

  it.each([
    ["declared MIME", { declaredMimeType: "application/json", declaredByteLength: TEXT_BYTES.byteLength }],
    ["declared size", { declaredMimeType: "text/plain", declaredByteLength: EVIDENCE_LIMIT_BYTES.TEXT_LOG + 1 }],
  ])("rejects a mismatched %s without trusting callback metadata", async (_label, callback) => {
    const context = harness({ upload: storedUpload() });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });

    await expect(context.service.verifyCompletedUpload({ uploadId: UPLOAD_ID, pathname: PATHNAME, ...callback }))
      .resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_INVALID" });
    expect(context.lifecycleState.upload?.status).toBe("PENDING");
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("rejects when the authenticated server reread disagrees with stored callback size", async () => {
    const context = harness({ upload: readyUpload() });
    context.blob.objects.set(PATHNAME, { bytes: new TextEncoder().encode("different bytes\n"), contentType: "text/plain" });

    await expect(context.service.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_INVALID" });
    expect(context.lifecycleState.upload?.status).toBe("REJECTED");
  });

  it("does not reread or rewrite a matching VERIFIED replay", async () => {
    const context = harness({ upload: storedUpload({
      status: "VERIFIED",
      verifiedKind: "TEXT_LOG",
      verifiedMimeType: "text/plain",
      verifiedByteLength: TEXT_BYTES.byteLength,
      verifiedSha256: TEXT_SHA,
      verifiedAt: NOW,
      readyDeclaredMimeType: "text/plain",
      readyDeclaredByteLength: TEXT_BYTES.byteLength,
      readyAt: NOW,
    }) });

    await expect(context.service.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
    })).resolves.toEqual({ kind: "VERIFIED", uploadId: UPLOAD_ID });
    expect(context.blob.store.read).not.toHaveBeenCalled();
    expect(context.lifecycleState.lifecycle.updateUploadFromStatus).not.toHaveBeenCalled();
  });

  it("leaves an expired pending intent unchanged at the callback boundary", async () => {
    const context = harness({ upload: storedUpload({ expiresAt: new Date("2026-08-22T11:59:59.000Z") }) });

    await expect(context.service.verifyCompletedUpload({
      uploadId: UPLOAD_ID,
      pathname: PATHNAME,
      declaredMimeType: "text/plain",
      declaredByteLength: TEXT_BYTES.byteLength,
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_EXPIRED" });
    expect(context.lifecycleState.upload?.status).toBe("PENDING");
    expect(context.authorizeAdmin).not.toHaveBeenCalled();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("leaves a ready upload retryable when Blob is unavailable and creates no evidence ref", async () => {
    const context = harness({ upload: readyUpload() });
    context.blob.store.read.mockRejectedValue(new Error("provider token and URL"));

    await expect(context.service.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_STORE_UNAVAILABLE" });
    expect(context.lifecycleState.upload?.status).toBe("READY_FOR_VERIFICATION");
    expect(context.repository.createEvidenceRefs).not.toHaveBeenCalled();
  });

  it("never locks an upload child when the claimed parent session is unavailable", async () => {
    const context = harness({ upload: readyUpload() });
    vi.mocked(context.repository.lockSessionAggregate).mockResolvedValue(null);

    await expect(context.service.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: "foreign-session",
      uploadId: UPLOAD_ID,
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_DENIED" });
    expect(context.lifecycleState.lifecycle.lockUpload).not.toHaveBeenCalled();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("denies foreign evidence IDOR before opening private bytes", async () => {
    const context = harness({ upload: storedUpload({ status: "VERIFIED" }) });
    context.lifecycleState.setReadEvidence({
      evidenceId: "evidence-a",
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
      objectPathname: PATHNAME,
      uploadTargetKind: "QUESTION",
      uploadTargetKey: QUESTION_ID,
      revisionTargetKind: "QUESTION",
      revisionTargetKey: QUESTION_ID,
      revisionReviewerUserId: CONTENT_ID,
      revisionRole: "CONTENT_REVIEWER",
      mimeType: "text/plain",
      byteLength: TEXT_BYTES.byteLength,
      sha256: TEXT_SHA,
      retentionStatus: "ACTIVE",
      uploadStatus: "VERIFIED",
      uploadRetentionStatus: "ACTIVE",
    });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });

    await expect(context.service.openAuthorizedEvidence({ actorUserId: "foreign-admin", evidenceId: "evidence-a" }))
      .resolves.toBeNull();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("opens only assigned ACTIVE evidence and returns no provider/pathname fields", async () => {
    const context = harness({ upload: storedUpload({ status: "VERIFIED" }) });
    context.lifecycleState.setReadEvidence({
      evidenceId: "evidence-a",
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
      objectPathname: PATHNAME,
      uploadTargetKind: "QUESTION",
      uploadTargetKey: QUESTION_ID,
      revisionTargetKind: "QUESTION",
      revisionTargetKey: QUESTION_ID,
      revisionReviewerUserId: CONTENT_ID,
      revisionRole: "CONTENT_REVIEWER",
      mimeType: "text/plain",
      byteLength: TEXT_BYTES.byteLength,
      sha256: TEXT_SHA,
      retentionStatus: "ACTIVE",
      uploadStatus: "VERIFIED",
      uploadRetentionStatus: "ACTIVE",
    });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });

    const result = await context.service.openAuthorizedEvidence({ actorUserId: CONTENT_ID, evidenceId: "evidence-a" });

    expect(result && Object.keys(result).sort()).toEqual(["byteLength", "mimeType", "stream"]);
    expect(result).toMatchObject({ mimeType: "text/plain", byteLength: TEXT_BYTES.byteLength });
    expect(JSON.stringify(result)).not.toContain(PATHNAME);
  });

  it("does not let the content reviewer open delivery evidence from the same session", async () => {
    const context = harness({ upload: storedUpload({ status: "VERIFIED" }) });
    context.lifecycleState.setReadEvidence({
      evidenceId: "evidence-delivery",
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
      objectPathname: PATHNAME,
      uploadTargetKind: "DELIVERY",
      uploadTargetKey: DELIVERY_CELL,
      revisionTargetKind: "DELIVERY",
      revisionTargetKey: DELIVERY_CELL,
      revisionReviewerUserId: DELIVERY_ID,
      revisionRole: "DELIVERY_REVIEWER",
      mimeType: "text/plain",
      byteLength: TEXT_BYTES.byteLength,
      sha256: TEXT_SHA,
      retentionStatus: "ACTIVE",
      uploadStatus: "VERIFIED",
      uploadRetentionStatus: "ACTIVE",
    });
    context.blob.objects.set(PATHNAME, { bytes: TEXT_BYTES, contentType: "text/plain" });

    await expect(context.service.openAuthorizedEvidence({
      actorUserId: CONTENT_ID,
      evidenceId: "evidence-delivery",
    })).resolves.toBeNull();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("fails closed when an evidence revision is linked across targets", async () => {
    const context = harness({ upload: storedUpload({ status: "VERIFIED" }) });
    context.lifecycleState.setReadEvidence({
      evidenceId: "evidence-cross-target",
      sessionId: SESSION_ID,
      uploadId: UPLOAD_ID,
      objectPathname: PATHNAME,
      uploadTargetKind: "QUESTION",
      uploadTargetKey: QUESTION_ID,
      revisionTargetKind: "DELIVERY",
      revisionTargetKey: DELIVERY_CELL,
      revisionReviewerUserId: CONTENT_ID,
      revisionRole: "CONTENT_REVIEWER",
      mimeType: "text/plain",
      byteLength: TEXT_BYTES.byteLength,
      sha256: TEXT_SHA,
      retentionStatus: "ACTIVE",
      uploadStatus: "VERIFIED",
      uploadRetentionStatus: "ACTIVE",
    });

    await expect(context.service.openAuthorizedEvidence({
      actorUserId: CONTENT_ID,
      evidenceId: "evidence-cross-target",
    })).resolves.toBeNull();
    expect(context.blob.store.read).not.toHaveBeenCalled();
  });

  it("lists deterministic orphan and 12-calendar-month binary-purge candidates without deleting", async () => {
    const context = harness();
    context.lifecycleState.setRetentionRows([
      {
        uploadId: "active-submitted",
        createdAt: new Date("2025-01-01T00:00:00.000Z"),
        expiresAt: new Date("2025-01-01T00:10:00.000Z"),
        verifiedAt: new Date("2025-01-01T00:05:00.000Z"),
        uploadStatus: "VERIFIED",
        uploadRetentionStatus: "ACTIVE",
        evidenceRefId: "evidence-active",
        evidenceRetentionStatus: "ACTIVE",
        sessionState: "IN_REVIEW",
        terminalAt: null,
      },
      {
        uploadId: "purge-calendar",
        createdAt: new Date("2025-08-01T00:00:00.000Z"),
        expiresAt: new Date("2025-08-01T00:10:00.000Z"),
        verifiedAt: new Date("2025-08-22T12:00:00.000Z"),
        uploadStatus: "VERIFIED",
        uploadRetentionStatus: "ACTIVE",
        evidenceRefId: "evidence-purge",
        evidenceRetentionStatus: "ACTIVE",
        sessionState: "FINALIZED",
        terminalAt: new Date("2025-07-31T12:00:00.000Z"),
      },
      {
        uploadId: "orphan-old",
        createdAt: new Date("2026-08-21T10:00:00.000Z"),
        expiresAt: new Date("2026-08-22T11:30:00.000Z"),
        verifiedAt: null,
        uploadStatus: "REJECTED",
        uploadRetentionStatus: "ACTIVE",
        evidenceRefId: null,
        evidenceRetentionStatus: null,
        sessionState: "IN_REVIEW",
        terminalAt: null,
      },
      {
        uploadId: "orphan-too-young",
        createdAt: new Date("2026-08-21T13:00:00.000Z"),
        expiresAt: new Date("2026-08-22T11:30:00.000Z"),
        verifiedAt: null,
        uploadStatus: "PENDING",
        uploadRetentionStatus: "ACTIVE",
        evidenceRefId: null,
        evidenceRetentionStatus: null,
        sessionState: "IN_REVIEW",
        terminalAt: null,
      },
    ]);

    await expect(context.service.listRetentionCandidates({ now: NOW })).resolves.toEqual([
      { uploadId: "orphan-old", action: "ORPHAN_CLEANUP", eligibleAt: "2026-08-22T11:30:00.000Z" },
      { uploadId: "purge-calendar", action: "BINARY_PURGE", eligibleAt: "2026-08-22T12:00:00.000Z" },
    ]);
    expect(context.blob.store.delete).not.toHaveBeenCalled();
    expect(context.lifecycleState.lifecycle.updateUploadFromStatus).not.toHaveBeenCalled();
  });
});

describe("Task 9 dependency lock scope", () => {
  it("changes only the exact @vercel/blob 2.8.0 graph and required shared runtime flags", () => {
    const base = "b1110a17293978f9bb4b737b2712868a1e06af56";
    const current = JSON.parse(readFileSync(resolve(process.cwd(), "package-lock.json"), "utf8"));
    const before = JSON.parse(execFileSync("git", ["show", `${base}:package-lock.json`], { encoding: "utf8" }));
    const added = new Set([
      "node_modules/@vercel/blob",
      "node_modules/@vercel/cli-config",
      "node_modules/@vercel/cli-config/node_modules/zod",
      "node_modules/@vercel/cli-exec",
      "node_modules/@vercel/oidc",
      "node_modules/async-retry",
      "node_modules/execa",
      "node_modules/get-stream",
      "node_modules/human-signals",
      "node_modules/is-buffer",
      "node_modules/is-node-process",
      "node_modules/is-stream",
      "node_modules/jose",
      "node_modules/merge-stream",
      "node_modules/mimic-fn",
      "node_modules/npm-run-path",
      "node_modules/onetime",
      "node_modules/os-paths",
      "node_modules/retry",
      "node_modules/signal-exit",
      "node_modules/strip-final-newline",
      "node_modules/throttleit",
      "node_modules/undici",
      "node_modules/xdg-app-paths",
      "node_modules/xdg-portable",
    ]);
    const sharedRuntime = new Set([
      "node_modules/cross-spawn",
      "node_modules/isexe",
      "node_modules/path-key",
      "node_modules/shebang-command",
      "node_modules/shebang-regex",
      "node_modules/which",
    ]);

    expect(current.packages[""].dependencies).toEqual({
      ...before.packages[""].dependencies,
      "@vercel/blob": "2.8.0",
    });
    for (const [pathname, value] of Object.entries(before.packages)) {
      if (pathname === "") continue;
      if (sharedRuntime.has(pathname)) {
        const expected = { ...(value as Record<string, unknown>) };
        delete expected.dev;
        expect(current.packages[pathname]).toEqual(expected);
      } else {
        expect(JSON.stringify(current.packages[pathname])).toBe(JSON.stringify(value));
      }
    }
    const actualAdded = Object.keys(current.packages).filter((pathname) => !(pathname in before.packages));
    expect(new Set(actualAdded)).toEqual(added);
    expect(current.packages["node_modules/@vercel/blob"].version).toBe("2.8.0");
    expect(current.packages["node_modules/@vercel/blob"].dependencies).toEqual({
      "@vercel/oidc": "^3.6.1",
      "async-retry": "^1.3.3",
      "is-buffer": "^2.0.5",
      "is-node-process": "^1.2.0",
      "throttleit": "^2.1.0",
      undici: "^6.23.0",
    });
    expect(JSON.stringify(current.packages).toLocaleLowerCase("en")).not.toContain("tailwindcss-oxide");
  });
});
