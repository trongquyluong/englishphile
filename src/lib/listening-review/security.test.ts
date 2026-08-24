import { createHash } from "node:crypto";

import type { Prisma } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ContentAdminTransactionAuthorizationError } from "@/lib/auth/content-admin-transaction";
import { CONTENT_CHECKLIST_KEYS, DELIVERY_CHECKLIST_KEYS } from "@/lib/listening-review/checklists";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import {
  EVIDENCE_LIMIT_BYTES,
  createEvidencePathname,
} from "@/lib/listening-review/evidence-policy";
import {
  createFakePrivateEvidenceStore,
  type PrivateEvidenceStore,
} from "@/lib/listening-review/evidence-store";
import {
  ListeningEvidenceService,
  type ListeningEvidenceLifecycleRepository,
  type StoredEvidenceUpload,
} from "@/lib/listening-review/evidence-service";
import {
  decideListeningReviewFeature,
  ListeningReviewFeatureUnavailableError,
  requireListeningReviewFeature,
} from "@/lib/listening-review/feature";
import {
  ListeningReviewInputError,
  parseQuestionReviewInput,
  parseUploadIntentPayload,
} from "@/lib/listening-review/input";
import type {
  ListeningReviewRepository,
  LockedListeningReviewSession,
  StoredIdempotencyResult,
  VerifiedEvidenceUpload,
} from "@/lib/listening-review/repository";
import {
  ListeningReviewService,
  ListeningReviewServiceError,
} from "@/lib/listening-review/service";
import type {
  CanonicalListeningSnapshot,
  ContentChecklistKey,
  DeliveryChecklistKey,
  ReviewChecklist,
} from "@/lib/listening-review/types";

const NOW = new Date("2026-08-22T12:00:00.000Z");
const SESSION_ID = "security-session-a";
const CREATOR_ID = "security-creator-admin";
const CONTENT_ID = "security-content-admin";
const DELIVERY_ID = "security-delivery-admin";
const UNASSIGNED_ID = "security-unassigned-admin";

const contentChecklist = Object.freeze(Object.fromEntries(
  CONTENT_CHECKLIST_KEYS.map((key) => [key, true]),
)) as ReviewChecklist<ContentChecklistKey>;

const deliveryChecklist = Object.freeze(Object.fromEntries(
  DELIVERY_CHECKLIST_KEYS.map((key) => [key, true]),
)) as ReviewChecklist<DeliveryChecklistKey>;

const snapshot: CanonicalListeningSnapshot = {
  contractVersion: 1,
  packId: "phase2-listening-pilot-001",
  gitCommitSha: "a".repeat(40),
  packHash: "b".repeat(64),
  questions: Array.from({ length: 8 }, (_, index) => ({
    questionId: `security-question-${index + 1}`,
    problemSlug: index < 4 ? "security-problem-mcq" : "security-problem-short",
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
    snapshotJson: structuredClone(snapshot) as unknown as Prisma.JsonValue,
    creatorUserId: CREATOR_ID,
    finalizedAt: null,
    assignments: [
      { id: "assignment-content", role: "CONTENT_REVIEWER", reviewerUserId: CONTENT_ID, reviewerCode: "SEC_CONTENT_01" },
      { id: "assignment-delivery", role: "DELIVERY_REVIEWER", reviewerUserId: DELIVERY_ID, reviewerCode: "SEC_DELIVERY_01" },
    ],
    questionReviews: [],
    deliveryChecks: [],
    evidenceRefs: [],
    ...overrides,
  };
}

function verifiedUpload(overrides: Partial<VerifiedEvidenceUpload> = {}): VerifiedEvidenceUpload {
  return {
    id: "security-upload-a",
    kind: "TEXT_LOG",
    objectPathname: `listening-review/${SESSION_ID}/security-upload-a.txt`,
    mimeType: "text/plain",
    byteLength: 24,
    sha256: "e".repeat(64),
    uploaderUserId: CONTENT_ID,
    ...overrides,
  };
}

function repositoryDouble(session: LockedListeningReviewSession = aggregate()): ListeningReviewRepository {
  return {
    listSessions: vi.fn().mockResolvedValue({ items: [], truncated: false }),
    findIdempotency: vi.fn().mockResolvedValue(null),
    reserveIdempotency: vi.fn().mockResolvedValue(undefined),
    completeIdempotency: vi.fn().mockResolvedValue(undefined),
    createSessionRecord: vi.fn().mockResolvedValue({ sessionId: SESSION_ID }),
    lockSessionAggregate: vi.fn(async (_tx, input: { sessionId: string }) => (
      input.sessionId === session.id ? structuredClone(session) : null
    )),
    getUserIdentity: vi.fn(async (_tx, input: { userId: string }) => ({
      id: input.userId,
      email: `${input.userId}@example.invalid`,
      role: "ADMIN" as const,
      displayName: `Synthetic ${input.userId}`,
    })),
    upsertAssignment: vi.fn().mockResolvedValue(undefined),
    transitionSessionState: vi.fn().mockResolvedValue(undefined),
    createQuestionReview: vi.fn().mockResolvedValue({ reviewId: "security-question-review" }),
    createDeliveryCheck: vi.fn().mockResolvedValue({ deliveryCheckId: "security-delivery-check" }),
    lockVerifiedUploadsForSubmission: vi.fn().mockResolvedValue([verifiedUpload()]),
    createEvidenceRefs: vi.fn().mockResolvedValue(undefined),
    incrementSessionVersion: vi.fn().mockResolvedValue(undefined),
  };
}

function serviceHarness(options: {
  repository?: ListeningReviewRepository;
  authorizeAdmin?: (tx: Prisma.TransactionClient, actorUserId: string) => Promise<{ id: string }>;
  readSnapshot?: () => Promise<CanonicalListeningSnapshot>;
  transaction?: <T>(callback: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>;
} = {}) {
  const repository = options.repository ?? repositoryDouble();
  const tx = { securityTransaction: true } as unknown as Prisma.TransactionClient;
  const transaction = options.transaction ?? (async <T>(callback: (value: Prisma.TransactionClient) => Promise<T>) => callback(tx));
  const prisma = {
    async $transaction<T>(callback: (value: Prisma.TransactionClient) => Promise<T>): Promise<T> {
      return transaction(callback);
    },
  };
  const authorizeAdmin = vi.fn(options.authorizeAdmin ?? (async (transactionClient: Prisma.TransactionClient, actorUserId: string) => {
    void transactionClient;
    return { id: actorUserId };
  }));
  const readCanonicalSnapshot = vi.fn(options.readSnapshot ?? (async () => structuredClone(snapshot)));
  const service = new ListeningReviewService({
    prisma,
    repository,
    authorizeAdmin: authorizeAdmin as never,
    readCanonicalSnapshot,
    now: () => new Date(NOW),
    ownerEmail: null,
  });
  return { service, repository, prisma, authorizeAdmin, readCanonicalSnapshot };
}

function questionCommand(overrides: Record<string, unknown> = {}) {
  return {
    actorUserId: CONTENT_ID,
    sessionId: SESSION_ID,
    questionId: snapshot.questions[0].questionId,
    result: "PASS" as const,
    checklist: contentChecklist,
    note: null,
    verifiedUploadIds: ["security-upload-a"],
    expectedVersion: 3,
    idempotencyKey: "security-question-key",
    ...overrides,
  };
}

function deliveryCommand(overrides: Record<string, unknown> = {}) {
  return {
    actorUserId: DELIVERY_ID,
    sessionId: SESSION_ID,
    ...REPRESENTATIVE_DELIVERY_CELLS[0],
    result: "PASS" as const,
    checklist: deliveryChecklist,
    note: null,
    verifiedUploadIds: ["security-upload-a"],
    expectedVersion: 3,
    idempotencyKey: "security-delivery-key",
    ...overrides,
  };
}

function parsedQuestionPayload(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: SESSION_ID,
    questionId: snapshot.questions[0].questionId,
    result: "PASS",
    checklist: contentChecklist,
    note: null,
    verifiedUploadIds: ["security-upload-a"],
    expectedVersion: 3,
    idempotencyKey: "security-parser-key",
    ...overrides,
  };
}

async function expectServiceCode(promise: Promise<unknown>, code: string): Promise<ListeningReviewServiceError> {
  const error = await promise.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(ListeningReviewServiceError);
  expect(error).toMatchObject({ code });
  return error as ListeningReviewServiceError;
}

function completeAggregate(input: {
  state?: "IN_REVIEW" | "READY_FOR_SIGN_OFF";
  version?: number;
  deliveryCellCount?: number;
} = {}): LockedListeningReviewSession {
  return aggregate({
    state: input.state ?? "IN_REVIEW",
    version: input.version ?? 15,
    questionReviews: snapshot.questions.map((question) => ({
      id: `review-${question.questionId}`,
      questionId: question.questionId,
      questionHash: question.questionHash,
      revision: 1,
      role: "CONTENT_REVIEWER",
      reviewerUserId: CONTENT_ID,
      reviewerCode: "SEC_CONTENT_01",
      result: "PASS",
      checklistJson: contentChecklist,
      note: null,
      verifiedEvidenceCount: 1,
      submittedAt: NOW,
    })),
    deliveryChecks: REPRESENTATIVE_DELIVERY_CELLS.slice(0, input.deliveryCellCount ?? 4).map((cell) => ({
      id: `check-${createHash("sha256").update(cell.cellKey).digest("hex").slice(0, 12)}`,
      ...cell,
      stale: false,
      revision: 1,
      role: "DELIVERY_REVIEWER",
      reviewerUserId: DELIVERY_ID,
      reviewerCode: "SEC_DELIVERY_01",
      result: "PASS",
      checklistJson: deliveryChecklist,
      note: null,
      verifiedEvidenceCount: 1,
      submittedAt: NOW,
    })),
  });
}

function readyUpload(overrides: Partial<StoredEvidenceUpload> = {}): StoredEvidenceUpload {
  return {
    id: "security-provider-upload",
    sessionId: SESSION_ID,
    targetQuestionId: snapshot.questions[0].questionId,
    targetCellKey: null,
    objectPathname: `listening-review/${SESSION_ID}/security-provider-upload.txt`,
    expectedKind: "TEXT_LOG",
    expectedMimeType: "text/plain",
    maxBytes: EVIDENCE_LIMIT_BYTES.TEXT_LOG,
    uploaderUserId: CONTENT_ID,
    expiresAt: new Date("2026-08-22T12:10:00.000Z"),
    status: "READY_FOR_VERIFICATION",
    verifiedKind: null,
    verifiedMimeType: null,
    verifiedByteLength: null,
    verifiedSha256: null,
    verifiedAt: null,
    readyDeclaredMimeType: "text/plain",
    readyDeclaredByteLength: 20,
    readyAt: NOW,
    retentionStatus: "ACTIVE",
    createdAt: NOW,
    ...overrides,
  };
}

function evidenceVerificationHarness(input: {
  store: PrivateEvidenceStore;
  upload: StoredEvidenceUpload;
}) {
  let currentUpload = structuredClone(input.upload);
  const repository = repositoryDouble();
  const lifecycle = {
    createUpload: vi.fn().mockResolvedValue(undefined),
    findUploadParent: vi.fn().mockResolvedValue({ sessionId: SESSION_ID }),
    lockUpload: vi.fn(async (_tx, request: { uploadId: string }) => (
      request.uploadId === currentUpload.id ? structuredClone(currentUpload) : null
    )),
    transitionCompletedCallback: vi.fn().mockResolvedValue("INVALID" as const),
    updateUploadFromStatus: vi.fn(async (_tx, request) => {
      if (request.uploadId !== currentUpload.id || request.expectedStatus !== currentUpload.status) return false;
      currentUpload = { ...currentUpload, ...request.changes };
      return true;
    }),
    findEvidenceForRead: vi.fn().mockResolvedValue(null),
    listRetentionRows: vi.fn().mockResolvedValue([]),
  } satisfies ListeningEvidenceLifecycleRepository;
  const tx = { evidenceTransaction: true } as unknown as Prisma.TransactionClient;
  const evidenceService = new ListeningEvidenceService({
    prisma: {
      async $transaction<T>(callback: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T> {
        return callback(tx);
      },
    },
    store: input.store,
    repository,
    lifecycleRepository: lifecycle,
    authorizeAdmin: (async (transactionClient: Prisma.TransactionClient, actorUserId: string) => {
      void transactionClient;
      return { id: actorUserId };
    }) as never,
    requireFeature: () => undefined,
    now: () => new Date(NOW),
  });
  return { evidenceService, lifecycle, getUpload: () => structuredClone(currentUpload) };
}

describe("Listening review adversarial security matrix", () => {
  it("rejects feature off before any workflow query", () => {
    const environment = {
      NODE_ENV: "development",
      LISTENING_REVIEW_WORKFLOW_ENABLED: "0",
    };
    let workflowQueries = 0;
    expect(decideListeningReviewFeature(environment)).toEqual({ enabled: false, reason: "FLAG_OFF" });
    expect(() => {
      requireListeningReviewFeature(environment);
      workflowQueries += 1;
    }).toThrow(ListeningReviewFeatureUnavailableError);
    expect(workflowQueries).toBe(0);
  });

  it("rejects an unauthenticated actor before idempotency or session reads", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({
      repository,
      authorizeAdmin: async () => { throw new ContentAdminTransactionAuthorizationError(); },
    });

    await expectServiceCode(context.service.submitQuestionReview(questionCommand({ actorUserId: "" })), "AUTHORIZATION_DENIED");
    expect(repository.findIdempotency).not.toHaveBeenCalled();
    expect(repository.lockSessionAggregate).not.toHaveBeenCalled();
  });

  it("rejects a learner before idempotency or private session reads", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({
      repository,
      authorizeAdmin: async (_tx, actorUserId) => {
        if (actorUserId === "security-learner") throw new ContentAdminTransactionAuthorizationError();
        return { id: actorUserId };
      },
    });

    await expectServiceCode(
      context.service.submitQuestionReview(questionCommand({ actorUserId: "security-learner" })),
      "AUTHORIZATION_DENIED",
    );
    expect(repository.findIdempotency).not.toHaveBeenCalled();
    expect(repository.lockSessionAggregate).not.toHaveBeenCalled();
  });

  it("rejects a current but unassigned admin", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({ repository });

    await expectServiceCode(
      context.service.submitQuestionReview(questionCommand({ actorUserId: UNASSIGNED_ID })),
      "REVIEWER_NOT_ASSIGNED",
    );
    expect(repository.createQuestionReview).not.toHaveBeenCalled();
  });

  it("rejects cross-session IDs without checking target evidence", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({ repository });

    await expectServiceCode(
      context.service.submitQuestionReview(questionCommand({ sessionId: "foreign-session" })),
      "SESSION_UNAVAILABLE",
    );
    expect(repository.lockVerifiedUploadsForSubmission).not.toHaveBeenCalled();
  });

  it("rejects same-role forgery at both parser and assigned-role service boundaries", async () => {
    expect(() => parseQuestionReviewInput(parsedQuestionPayload({ role: "DELIVERY_REVIEWER" })))
      .toThrow(ListeningReviewInputError);

    const repository = repositoryDouble();
    const context = serviceHarness({ repository });
    await expectServiceCode(
      context.service.submitDeliveryCheck(deliveryCommand({ actorUserId: CONTENT_ID })),
      "REVIEWER_NOT_ASSIGNED",
    );
    expect(repository.createDeliveryCheck).not.toHaveBeenCalled();
  });

  it("rejects the same user in both reviewer roles", async () => {
    const session = aggregate({
      state: "DRAFT",
      version: 1,
      assignments: [{
        id: "assignment-delivery",
        role: "DELIVERY_REVIEWER",
        reviewerUserId: CONTENT_ID,
        reviewerCode: "SEC_DELIVERY_01",
      }],
    });
    const repository = repositoryDouble(session);
    const context = serviceHarness({ repository });

    await expectServiceCode(context.service.assignReviewer({
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      role: "CONTENT_REVIEWER",
      reviewerUserId: CONTENT_ID,
      reviewerCode: "SEC_CONTENT_01",
      expectedVersion: 1,
      idempotencyKey: "security-dual-role",
    }), "REVIEWERS_NOT_DISTINCT");
    expect(repository.upsertAssignment).not.toHaveBeenCalled();
  });

  it("rejects a stale canonical hash before upload consumption", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({
      repository,
      readSnapshot: async () => ({ ...structuredClone(snapshot), packHash: "f".repeat(64) }),
    });

    await expectServiceCode(context.service.submitQuestionReview(questionCommand()), "SNAPSHOT_STALE");
    expect(repository.lockVerifiedUploadsForSubmission).not.toHaveBeenCalled();
  });

  it("rejects an optimistic version race before decision insertion", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({ repository });

    await expectServiceCode(
      context.service.submitQuestionReview(questionCommand({ expectedVersion: 2 })),
      "VERSION_CONFLICT",
    );
    expect(repository.createQuestionReview).not.toHaveBeenCalled();
  });

  it("rejects idempotency replay with an altered body before mutable checks", async () => {
    const repository = repositoryDouble();
    let stored: StoredIdempotencyResult | null = null;
    let reservation: Omit<StoredIdempotencyResult, "status" | "resultJson"> | null = null;
    vi.mocked(repository.findIdempotency).mockImplementation(async () => stored);
    vi.mocked(repository.reserveIdempotency).mockImplementation(async (_tx, input) => {
      reservation = {
        action: input.action,
        sessionId: input.sessionId,
        requestDigest: input.requestDigest,
      };
    });
    vi.mocked(repository.completeIdempotency).mockImplementation(async (_tx, input) => {
      if (!reservation) throw new Error("Security idempotency reservation is missing.");
      stored = { status: "COMPLETED", ...reservation, resultJson: input.resultJson };
    });
    const context = serviceHarness({ repository });

    await expect(context.service.submitQuestionReview(questionCommand())).resolves.toEqual({ revision: 1 });
    const sessionReadsBeforeConflict = vi.mocked(repository.lockSessionAggregate).mock.calls.length;
    await expectServiceCode(
      context.service.submitQuestionReview(questionCommand({ expectedVersion: 999 })),
      "IDEMPOTENCY_CONFLICT",
    );
    expect(repository.lockSessionAggregate).toHaveBeenCalledTimes(sessionReadsBeforeConflict);
  });

  it("rejects PASS without verified evidence", async () => {
    const repository = repositoryDouble();
    const context = serviceHarness({ repository });

    await expectServiceCode(
      context.service.submitQuestionReview(questionCommand({ verifiedUploadIds: [] })),
      "REQUIRED_EVIDENCE_MISSING",
    );
    expect(repository.lockVerifiedUploadsForSubmission).not.toHaveBeenCalled();
  });

  it("rejects forged verified metadata after re-reading bytes from the fake private store", async () => {
    const bytes = new TextEncoder().encode("verified evidence bytes\n");
    const pathname = `listening-review/${SESSION_ID}/security-provider-upload.txt`;
    const store = createFakePrivateEvidenceStore([{ pathname, contentType: "text/plain", bytes }]);
    const context = evidenceVerificationHarness({
      store,
      upload: readyUpload({ readyDeclaredByteLength: bytes.byteLength - 1 }),
    });

    await expect(context.evidenceService.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: "security-provider-upload",
    })).resolves.toEqual({ kind: "REJECTED", code: "EVIDENCE_UPLOAD_INVALID" });
    expect(context.getUpload()).toMatchObject({ status: "REJECTED" });
    expect(context.lifecycle.updateUploadFromStatus).toHaveBeenCalledTimes(1);
  });

  it("keeps malicious notes inert and rejects a client filename before pathname generation", () => {
    const malicious = "<img src=x onerror=alert('PRIVATE_XSS_SENTINEL')>../../secret.txt";
    const parsed = parseQuestionReviewInput(parsedQuestionPayload({ note: malicious }));
    expect(parsed.note).toBe(malicious);
    expect(Object.getOwnPropertyDescriptor(parsed, "note")).toMatchObject({ value: malicious });

    expect(() => parseUploadIntentPayload({
      sessionId: SESSION_ID,
      targetKind: "QUESTION",
      targetKey: snapshot.questions[0].questionId,
      evidenceKind: "TEXT_LOG",
      declaredMimeType: "text/plain",
      idempotencyKey: "security-upload-intent",
      fileName: malicious,
    })).toThrow(ListeningReviewInputError);
    expect(createEvidencePathname({
      sessionId: SESSION_ID,
      uploadId: "server-opaque-upload",
      kind: "TEXT_LOG",
    })).toBe(`listening-review/${SESSION_ID}/server-opaque-upload.txt`);
  });

  it("rejects getter and throwing-proxy payloads without invoking accessors", () => {
    let getterCalls = 0;
    const getterPayload = parsedQuestionPayload();
    Object.defineProperty(getterPayload, "result", {
      enumerable: true,
      get() {
        getterCalls += 1;
        return "PASS";
      },
    });
    expect(() => parseQuestionReviewInput(getterPayload)).toThrow(ListeningReviewInputError);
    expect(getterCalls).toBe(0);

    const proxy = new Proxy(parsedQuestionPayload(), {
      ownKeys() {
        throw new Error("PRIVATE_PROXY_SENTINEL");
      },
    });
    expect(() => parseQuestionReviewInput(proxy)).toThrow(ListeningReviewInputError);
  });

  it("bounds a private provider failure without accepting or mutating the upload", async () => {
    const store: PrivateEvidenceStore = {
      async read() {
        throw new Error("PRIVATE_PROVIDER_FAILURE_SENTINEL");
      },
      async delete() {
        throw new Error("Deletion must remain unreachable.");
      },
    };
    const context = evidenceVerificationHarness({ store, upload: readyUpload() });

    const result = await context.evidenceService.verifyAuthorizedUpload({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      uploadId: "security-provider-upload",
    });
    expect(result).toEqual({ kind: "REJECTED", code: "EVIDENCE_STORE_UNAVAILABLE" });
    expect(JSON.stringify(result)).not.toContain("PRIVATE_PROVIDER_FAILURE_SENTINEL");
    expect(context.getUpload()).toMatchObject({ status: "READY_FOR_VERIFICATION" });
    expect(context.lifecycle.updateUploadFromStatus).not.toHaveBeenCalled();
  });

  it("rolls back a partial decision when the database fails during evidence binding", async () => {
    const repository = repositoryDouble();
    const durableRows: string[] = [];
    vi.mocked(repository.createQuestionReview).mockImplementation(async () => {
      durableRows.push("decision");
      return { reviewId: "partial-question-review" };
    });
    vi.mocked(repository.createEvidenceRefs).mockRejectedValue(new Error("PRIVATE_DATABASE_FAILURE_SENTINEL"));
    const tx = { rollbackTransaction: true } as unknown as Prisma.TransactionClient;
    const context = serviceHarness({
      repository,
      transaction: async <T>(callback: (transaction: Prisma.TransactionClient) => Promise<T>) => {
        const before = [...durableRows];
        try {
          return await callback(tx);
        } catch (error) {
          durableRows.splice(0, durableRows.length, ...before);
          throw error;
        }
      },
    });

    const error = await expectServiceCode(context.service.submitQuestionReview(questionCommand()), "DEPENDENCY_FAILURE");
    expect(durableRows).toEqual([]);
    expect(repository.completeIdempotency).not.toHaveBeenCalled();
    expect(error.message).not.toContain("PRIVATE_DATABASE_FAILURE_SENTINEL");
  });

  it("rejects forged physical labels that do not match the canonical delivery cell", async () => {
    const repository = repositoryDouble();
    vi.mocked(repository.lockVerifiedUploadsForSubmission).mockResolvedValueOnce([
      verifiedUpload({ uploaderUserId: DELIVERY_ID }),
    ]);
    const context = serviceHarness({ repository });

    await expectServiceCode(
      context.service.submitDeliveryCheck(deliveryCommand({ environment: "CLOUD_DEVICE" })),
      "DELIVERY_CELL_INVALID",
    );
    expect(repository.createDeliveryCheck).not.toHaveBeenCalled();
  });

  it("blocks readiness when the representative delivery matrix is incomplete", async () => {
    const repository = repositoryDouble(completeAggregate({ deliveryCellCount: 3, version: 15 }));
    const context = serviceHarness({ repository });

    await expectServiceCode(context.service.transitionSession({
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      action: "READY_FOR_SIGN_OFF",
      expectedVersion: 15,
      idempotencyKey: "security-incomplete-matrix",
    }), "DELIVERY_COVERAGE_INCOMPLETE");
    expect(repository.transitionSessionState).not.toHaveBeenCalled();
  });

  it("rejects a direct IN_REVIEW to FINALIZED attempt even when readiness data is complete", async () => {
    const repository = repositoryDouble(completeAggregate({ state: "IN_REVIEW", version: 15, deliveryCellCount: 4 }));
    const context = serviceHarness({ repository });

    await expectServiceCode(context.service.transitionSession({
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      action: "FINALIZED",
      expectedVersion: 15,
      idempotencyKey: "security-direct-finalize",
    }), "STATE_TRANSITION_DENIED");
    expect(repository.transitionSessionState).not.toHaveBeenCalled();
  });
});
