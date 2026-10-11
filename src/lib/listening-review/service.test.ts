import { createHash } from "node:crypto";

import type { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ContentAdminTransactionAuthorizationError } from "@/lib/auth/content-admin-transaction";
import { CONTENT_CHECKLIST_KEYS, DELIVERY_CHECKLIST_KEYS } from "@/lib/listening-review/checklists";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import type {
  LockedListeningReviewSession,
  ListeningReviewRepository,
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
const SESSION_ID = "session-a";
const CREATOR_ID = "creator-admin";
const CONTENT_ID = "content-admin";
const DELIVERY_ID = "delivery-admin";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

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
    creatorUserId: CREATOR_ID,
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

function verifiedUpload(id = "upload-a"): VerifiedEvidenceUpload {
  return {
    id,
    kind: "SCREENSHOT",
    objectPathname: `private/evidence/${id}.png`,
    mimeType: "image/png",
    byteLength: 123,
    sha256: "e".repeat(64),
    uploaderUserId: CONTENT_ID,
  };
}

function userIdentity(userId: string) {
  return {
    id: userId,
    email: `${userId}@example.com`,
    role: "ADMIN" as const,
    displayName: `Display ${userId}`,
  };
}

function repositoryDouble(session: LockedListeningReviewSession = aggregate()) {
  return {
    listSessions: vi.fn().mockResolvedValue({ items: [], truncated: false }),
    findIdempotency: vi.fn().mockResolvedValue(null),
    reserveIdempotency: vi.fn().mockResolvedValue(undefined),
    completeIdempotency: vi.fn().mockResolvedValue(undefined),
    createSessionRecord: vi.fn().mockResolvedValue({ sessionId: SESSION_ID }),
    lockSessionAggregate: vi.fn().mockResolvedValue(session),
    getUserIdentity: vi.fn().mockImplementation(async (_tx, input: { userId: string }) => userIdentity(input.userId)),
    upsertAssignment: vi.fn().mockResolvedValue(undefined),
    transitionSessionState: vi.fn().mockResolvedValue(undefined),
    createQuestionReview: vi.fn().mockResolvedValue({ reviewId: "question-review-a" }),
    createDeliveryCheck: vi.fn().mockResolvedValue({ deliveryCheckId: "delivery-check-a" }),
    lockVerifiedUploadsForSubmission: vi.fn().mockResolvedValue([verifiedUpload()]),
    createEvidenceRefs: vi.fn().mockResolvedValue(undefined),
    incrementSessionVersion: vi.fn().mockResolvedValue(undefined),
  } as unknown as ListeningReviewRepository;
}

function serviceWith(
  repository: ListeningReviewRepository,
  options: {
    authorizeAdmin?: (tx: unknown, actorUserId: string) => Promise<{ id: string }>;
    readSnapshot?: () => Promise<CanonicalListeningSnapshot>;
  } = {},
) {
  const tx = { marker: "same-transaction" };
  const prisma = {
    $transaction: vi.fn(async (callback: (value: unknown) => Promise<unknown>) => callback(tx)),
  };
  const authorizeAdmin = vi.fn(options.authorizeAdmin ?? (async (_tx, actorUserId) => ({ id: actorUserId })));
  const readCanonicalSnapshot = vi.fn(options.readSnapshot ?? (async () => snapshot));
  const service = new ListeningReviewService({
    prisma: prisma as never,
    repository,
    authorizeAdmin: authorizeAdmin as never,
    readCanonicalSnapshot,
    now: () => NOW,
    ownerEmail: "owner@example.com",
  });
  return { service, prisma, repository, authorizeAdmin, readCanonicalSnapshot, tx };
}

function questionCommand(overrides: Record<string, unknown> = {}) {
  return {
    actorUserId: CONTENT_ID,
    sessionId: SESSION_ID,
    questionId: snapshot.questions[0].questionId,
    result: "PASS" as const,
    checklist: contentChecklist,
    note: null,
    verifiedUploadIds: ["upload-a"],
    expectedVersion: 3,
    idempotencyKey: "question-key",
    ...overrides,
  };
}

describe("privacy-safe create diagnostics", () => {
  function capture() {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "a".repeat(40));
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    return () => log.mock.calls.map(([line]) => JSON.parse(line as string) as Record<string, unknown>);
  }

  it("records successful create boundaries with a generated correlation and only allowed fields", async () => {
    const logs = capture();
    const { service } = serviceWith(repositoryDouble());
    await expect(service.createSession({ actorUserId: CREATOR_ID, idempotencyKey: "private-key" }))
      .resolves.toEqual({ sessionId: SESSION_ID });
    expect(logs().map((entry) => entry.stage)).toEqual([
      "TRANSACTION_START", "ADMIN_AUTHORIZATION", "IDEMPOTENCY_LOOKUP", "SNAPSHOT_CONSTRUCTION",
      "EIGHT_QUESTION_VALIDATION", "IDEMPOTENCY_WRITE", "SESSION_CREATION", "IDEMPOTENCY_COMPLETION",
      "TRANSACTION_COMMIT",
    ]);
    for (const entry of logs()) {
      expect(Object.keys(entry).sort()).toEqual(["correlationId", "deploymentShaSuffix", "stage", "success", "timestamp"]);
      expect(entry.correlationId).toMatch(/^[a-f0-9-]{36}$/);
      expect(entry.success).toBe(true);
      expect(entry.deploymentShaSuffix).toBe("aaaaaaaa");
    }
    expect(new Set(logs().map((entry) => entry.correlationId)).size).toBe(1);
    const serialized = JSON.stringify(logs());
    for (const value of [CREATOR_ID, SESSION_ID, "private-key", "owner@example.com", "a".repeat(40)]) {
      expect(serialized).not.toContain(value);
    }
  });

  it.each([
    ["authorization", "ADMIN_AUTHORIZATION"],
    ["lookup", "IDEMPOTENCY_LOOKUP"],
    ["snapshot", "SNAPSHOT_CONSTRUCTION"],
    ["questions", "EIGHT_QUESTION_VALIDATION"],
    ["reserve", "IDEMPOTENCY_WRITE"],
    ["create", "SESSION_CREATION"],
    ["complete", "IDEMPOTENCY_COMPLETION"],
    ["commit", "TRANSACTION_COMMIT"],
    ["start", "TRANSACTION_START"],
  ])("identifies %s failure without logging the exception payload or leaving committed rows", async (failure, stage) => {
    const logs = capture();
    const sensitive = new Error("private-person@example.com postgres://secret session-secret private-key");
    sensitive.name = "private-account-id";
    const persisted = { sessions: 0, idempotency: 0 };
    const repository = repositoryDouble();
    vi.mocked(repository.findIdempotency).mockImplementation(async () => {
      if (failure === "lookup") throw sensitive;
      return null;
    });
    vi.mocked(repository.reserveIdempotency).mockImplementation(async (tx) => {
      if (failure === "reserve") throw sensitive;
      (tx as unknown as typeof persisted).idempotency += 1;
    });
    vi.mocked(repository.createSessionRecord).mockImplementation(async (tx) => {
      if (failure === "create") throw sensitive;
      (tx as unknown as typeof persisted).sessions += 1;
      return { sessionId: SESSION_ID };
    });
    vi.mocked(repository.completeIdempotency).mockImplementation(async () => {
      if (failure === "complete") throw sensitive;
    });
    const service = new ListeningReviewService({
      repository,
      prisma: { $transaction: async (callback) => {
        if (failure === "start") throw sensitive;
        const pending = { ...persisted };
        const result = await callback(pending as unknown as Prisma.TransactionClient);
        if (failure === "commit") throw sensitive;
        Object.assign(persisted, pending);
        return result;
      } },
      authorizeAdmin: async () => {
        if (failure === "authorization") throw sensitive;
        return { id: CREATOR_ID } as never;
      },
      readCanonicalSnapshot: async () => {
        if (failure === "snapshot") throw sensitive;
        return failure === "questions" ? { ...snapshot, questions: snapshot.questions.slice(0, 7) } : snapshot;
      },
    });
    await expect(service.createSession({ actorUserId: CREATOR_ID, idempotencyKey: "private-key" }))
      .rejects.toThrow("Không thể xử lý yêu cầu duyệt.");
    expect(logs().filter((entry) => entry.success === false).map((entry) => entry.stage)).toEqual([stage]);
    expect(persisted).toEqual({ sessions: 0, idempotency: 0 });
    const serialized = JSON.stringify(logs());
    for (const value of [sensitive.message, sensitive.name, CREATOR_ID, SESSION_ID, "private-key"]) {
      expect(serialized).not.toContain(value);
    }
  });

  it("retains the allowed transaction dependency code before the generic service mapping", async () => {
    const logs = capture();
    const service = new ListeningReviewService({ prisma: { $transaction: async () => {
      throw Object.assign(new Error("private-connection"), { name: "PrismaClientKnownRequestError", code: "P2028" });
    } } });
    await expect(service.createSession({ actorUserId: CREATOR_ID, idempotencyKey: "private-key" }))
      .rejects.toThrow("Không thể xử lý yêu cầu duyệt.");
    expect(logs().at(-1)).toMatchObject({ stage: "TRANSACTION_START", success: false, errorClass: "PrismaClientKnownRequestError", errorCode: "P2028" });
  });
});

function deliveryCommand(overrides: Record<string, unknown> = {}) {
  return {
    actorUserId: DELIVERY_ID,
    sessionId: SESSION_ID,
    ...REPRESENTATIVE_DELIVERY_CELLS[0],
    result: "PASS" as const,
    checklist: deliveryChecklist,
    note: null,
    verifiedUploadIds: ["upload-a"],
    expectedVersion: 3,
    idempotencyKey: "delivery-key",
    ...overrides,
  };
}

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.catch((value) => value);
  expect(error).toBeInstanceOf(ListeningReviewServiceError);
  expect(error).toMatchObject({ code });
  return error as ListeningReviewServiceError;
}

function completeAggregate(state: "IN_REVIEW" | "READY_FOR_SIGN_OFF" | "FINALIZED", version: number) {
  const questionReviews = snapshot.questions.map((question) => ({
    id: `review-${question.questionId}`,
    questionId: question.questionId,
    questionHash: question.questionHash,
    revision: 1,
    role: "CONTENT_REVIEWER" as const,
    reviewerUserId: CONTENT_ID,
    reviewerCode: "CONTENT_01",
    result: "PASS" as const,
    checklistJson: contentChecklist,
    note: null,
    verifiedEvidenceCount: 1,
    submittedAt: NOW,
  }));
  const deliveryChecks = REPRESENTATIVE_DELIVERY_CELLS.slice(0, 4).map((cell) => ({
    id: `check-${cell.cellKey}`,
    ...cell,
    stale: false,
    revision: 1,
    role: "DELIVERY_REVIEWER" as const,
    reviewerUserId: DELIVERY_ID,
    reviewerCode: "DELIVERY_01",
    result: "PASS" as const,
    checklistJson: deliveryChecklist,
    note: null,
    verifiedEvidenceCount: 1,
    submittedAt: NOW,
  }));
  return aggregate({
    state,
    version,
    finalizedAt: state === "FINALIZED" ? NOW : null,
    questionReviews,
    deliveryChecks,
  });
}

describe("ListeningReviewService", () => {
  it("xác thực trong transaction rồi chiếu danh sách phiên hữu hạn không lộ trường lưu trữ riêng", async () => {
    const calls: string[] = [];
    const repository = repositoryDouble();
    vi.mocked(repository.listSessions).mockImplementation(async () => {
      calls.push("list");
      return { items: [{
        id: "session-list-a",
        state: "IN_REVIEW",
        version: 8,
        packId: snapshot.packId,
        packHash: snapshot.packHash,
        gitCommitSha: snapshot.gitCommitSha,
        creatorUserId: CREATOR_ID,
        finalizedAt: null,
        createdAt: "2026-08-21T00:00:00.000Z",
        updatedAt: "2026-08-22T00:00:00.000Z",
        assignments: [
          { role: "CONTENT_REVIEWER", reviewerCode: "CONTENT_PRIVATE" },
          { role: "DELIVERY_REVIEWER", reviewerCode: "DELIVERY_PRIVATE" },
        ],
      }], truncated: true };
    });
    const context = serviceWith(repository, {
      authorizeAdmin: async () => { calls.push("authorize"); return { id: CREATOR_ID }; },
    });

    const result = await context.service.listSessions({ actorUserId: CREATOR_ID });
    expect(result).toEqual({
      sessions: [{
        sessionId: "session-list-a",
        state: "IN_REVIEW",
        version: 8,
        updatedAt: "2026-08-22T00:00:00.000Z",
        assignedRoles: ["CONTENT_REVIEWER", "DELIVERY_REVIEWER"],
        canManageLifecycle: true,
      }],
      truncated: true,
    });
    expect(calls).toEqual(["authorize", "list"]);
    expect(repository.listSessions).toHaveBeenCalledWith(context.tx);
    expect(JSON.stringify(result)).not.toMatch(/packHash|gitCommitSha|creatorUserId|reviewerCode|PRIVATE/);
  });

  it("không truy vấn danh sách phiên khi quyền admin bị từ chối", async () => {
    const repository = repositoryDouble();
    const context = serviceWith(repository, {
      authorizeAdmin: async () => { throw new ContentAdminTransactionAuthorizationError(); },
    });

    await expectCode(context.service.listSessions({ actorUserId: "student-a" }), "AUTHORIZATION_DENIED");
    expect(repository.listSessions).not.toHaveBeenCalled();
  });

  it("authorizes before idempotency and creates the fixed canonical server snapshot", async () => {
    const calls: string[] = [];
    const repository = repositoryDouble();
    vi.mocked(repository.findIdempotency).mockImplementation(async () => { calls.push("idempotency"); return null; });
    vi.mocked(repository.reserveIdempotency).mockImplementation(async () => { calls.push("reserve"); });
    vi.mocked(repository.createSessionRecord).mockImplementation(async () => { calls.push("create"); return { sessionId: SESSION_ID }; });
    const context = serviceWith(repository, {
      authorizeAdmin: async () => { calls.push("authorize"); return { id: CREATOR_ID }; },
      readSnapshot: async () => { calls.push("snapshot"); return snapshot; },
    });

    await expect(context.service.createSession({ actorUserId: CREATOR_ID, idempotencyKey: "create-key" }))
      .resolves.toEqual({ sessionId: SESSION_ID });

    expect(calls).toEqual(["authorize", "idempotency", "snapshot", "reserve", "create"]);
    expect(repository.createSessionRecord).toHaveBeenCalledWith(context.tx, {
      creatorUserId: CREATOR_ID,
      snapshot,
    });
    expect(repository.completeIdempotency).toHaveBeenCalledWith(context.tx, {
      actorUserId: CREATOR_ID,
      idempotencyKey: "create-key",
      resultJson: { sessionId: SESSION_ID },
    });
  });

  it("allows only the current-admin session creator to assign in DRAFT", async () => {
    const draft = aggregate({ state: "DRAFT", version: 1, assignments: [] });
    const repository = repositoryDouble(draft);
    const context = serviceWith(repository);
    const command = {
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      role: "CONTENT_REVIEWER" as const,
      reviewerUserId: CONTENT_ID,
      reviewerCode: "CONTENT_01",
      expectedVersion: 1,
      idempotencyKey: "assignment-key",
    };

    await expect(context.service.assignReviewer(command)).resolves.toBeUndefined();
    expect(repository.upsertAssignment).toHaveBeenCalledWith(context.tx, {
      sessionId: SESSION_ID,
      role: "CONTENT_REVIEWER",
      reviewerUserId: CONTENT_ID,
      reviewerCode: "CONTENT_01",
      assignedByUserId: CREATOR_ID,
    });
    expect(repository.incrementSessionVersion).toHaveBeenCalledWith(context.tx, { sessionId: SESSION_ID });

    vi.mocked(repository.lockSessionAggregate).mockResolvedValueOnce({ ...draft, creatorUserId: "another-admin" });
    await expectCode(context.service.assignReviewer({ ...command, idempotencyKey: "not-creator-key" }), "ASSIGNMENT_DENIED");

    vi.mocked(repository.lockSessionAggregate).mockResolvedValueOnce({ ...draft, state: "IN_REVIEW" });
    await expectCode(context.service.assignReviewer({ ...command, idempotencyKey: "after-start-key" }), "STATE_TRANSITION_DENIED");
  });

  it("rejects a non-admin reviewer and same-user dual-role assignments", async () => {
    const repository = repositoryDouble(aggregate({
      state: "DRAFT",
      version: 1,
      assignments: [{ id: "delivery", role: "DELIVERY_REVIEWER", reviewerUserId: CONTENT_ID, reviewerCode: "DELIVERY_01" }],
    }));
    const context = serviceWith(repository);
    const command = {
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      role: "CONTENT_REVIEWER" as const,
      reviewerUserId: CONTENT_ID,
      reviewerCode: "CONTENT_02",
      expectedVersion: 1,
      idempotencyKey: "same-user-key",
    };

    await expectCode(context.service.assignReviewer(command), "REVIEWERS_NOT_DISTINCT");

    vi.mocked(repository.lockSessionAggregate).mockResolvedValueOnce(aggregate({ state: "DRAFT", version: 1, assignments: [] }));
    vi.mocked(repository.getUserIdentity).mockResolvedValueOnce({
      id: CONTENT_ID,
      email: "student@example.com",
      role: "STUDENT",
      displayName: "Student",
    });
    await expectCode(context.service.assignReviewer({ ...command, idempotencyKey: "student-key" }), "REVIEWER_NOT_ADMIN");
  });

  it("allocates max plus one under the session lock and stores only the assigned role snapshot", async () => {
    const current = aggregate({
      questionReviews: [
        {
          id: "review-1", questionId: snapshot.questions[0].questionId, questionHash: snapshot.questions[0].questionHash,
          revision: 1, role: "CONTENT_REVIEWER", reviewerUserId: CONTENT_ID, reviewerCode: "CONTENT_01",
          result: "NEEDS_CHANGES", checklistJson: {}, note: "Sửa.", verifiedEvidenceCount: 0, submittedAt: NOW,
        },
        {
          id: "review-2", questionId: snapshot.questions[0].questionId, questionHash: snapshot.questions[0].questionHash,
          revision: 2, role: "CONTENT_REVIEWER", reviewerUserId: CONTENT_ID, reviewerCode: "CONTENT_01",
          result: "BLOCKED", checklistJson: {}, note: "Chặn.", verifiedEvidenceCount: 0, submittedAt: NOW,
        },
      ],
    });
    const repository = repositoryDouble(current);
    const context = serviceWith(repository);

    await expect(context.service.submitQuestionReview(questionCommand())).resolves.toEqual({ revision: 3 });

    expect(repository.createQuestionReview).toHaveBeenCalledWith(context.tx, expect.objectContaining({
      sessionId: SESSION_ID,
      questionId: snapshot.questions[0].questionId,
      questionHash: snapshot.questions[0].questionHash,
      revision: 3,
      role: "CONTENT_REVIEWER",
      reviewerUserId: CONTENT_ID,
      reviewerCode: "CONTENT_01",
      reviewerDisplayName: `Display ${CONTENT_ID}`,
      result: "PASS",
      verifiedEvidenceCount: 1,
    }));
    expect(repository.createEvidenceRefs).toHaveBeenCalledWith(context.tx, {
      sessionId: SESSION_ID,
      questionReviewId: "question-review-a",
      deliveryCheckId: null,
      uploads: [verifiedUpload()],
    });
    expect(repository.incrementSessionVersion).toHaveBeenCalledWith(context.tx, { sessionId: SESSION_ID });
  });

  it("does not grant the creator an implicit override of an assigned reviewer role", async () => {
    const repository = repositoryDouble();
    const context = serviceWith(repository);

    await expectCode(context.service.submitQuestionReview(questionCommand({ actorUserId: CREATOR_ID })), "REVIEWER_NOT_ASSIGNED");
    expect(repository.createQuestionReview).not.toHaveBeenCalled();
  });

  it("rejects incomplete PASS evidence/checklists and requires notes for blocking results", async () => {
    const repository = repositoryDouble();
    const context = serviceWith(repository);

    await expectCode(context.service.submitQuestionReview(questionCommand({ verifiedUploadIds: [] })), "REQUIRED_EVIDENCE_MISSING");
    await expectCode(context.service.submitQuestionReview(questionCommand({
      idempotencyKey: "checklist-key",
      checklist: { ...contentChecklist, LINGUISTICALLY_CORRECT: false },
    })), "CHECKLIST_INVALID");
    await expectCode(context.service.submitQuestionReview(questionCommand({
      idempotencyKey: "note-key",
      result: "NEEDS_CHANGES",
      checklist: {},
      note: "   ",
      verifiedUploadIds: [],
    })), "REVIEW_NOTE_REQUIRED");
  });

  it("binds only the complete exact verified-upload set in the same transaction as the immutable decision", async () => {
    const repository = repositoryDouble();
    vi.mocked(repository.lockVerifiedUploadsForSubmission).mockResolvedValueOnce([]);
    const context = serviceWith(repository);

    await expectCode(context.service.submitQuestionReview(questionCommand()), "EVIDENCE_INVALID");
    expect(repository.createQuestionReview).not.toHaveBeenCalled();
    expect(repository.createEvidenceRefs).not.toHaveBeenCalled();

    vi.mocked(repository.lockVerifiedUploadsForSubmission).mockResolvedValueOnce([verifiedUpload()]);
    await context.service.submitQuestionReview(questionCommand({ idempotencyKey: "atomic-key" }));
    expect(vi.mocked(repository.createQuestionReview).mock.calls[0][0]).toBe(context.tx);
    expect(vi.mocked(repository.createEvidenceRefs).mock.calls[0][0]).toBe(context.tx);
    expect(vi.mocked(repository.completeIdempotency).mock.calls.at(-1)?.[0]).toBe(context.tx);
  });

  it("refreshes the canonical content hash on every submission and rejects stale content", async () => {
    const staleSnapshot = { ...snapshot, packHash: "f".repeat(64) };
    const repository = repositoryDouble();
    const context = serviceWith(repository, { readSnapshot: async () => staleSnapshot });

    await expectCode(context.service.submitQuestionReview(questionCommand()), "SNAPSHOT_STALE");
    expect(context.readCanonicalSnapshot).toHaveBeenCalledTimes(1);
    expect(repository.lockVerifiedUploadsForSubmission).not.toHaveBeenCalled();
  });

  it("validates the server catalog tuple and optimistic session version before delivery insertion", async () => {
    const repository = repositoryDouble();
    const context = serviceWith(repository);

    await expectCode(context.service.submitDeliveryCheck(deliveryCommand({ browser: "EDGE" })), "DELIVERY_CELL_INVALID");
    await expectCode(context.service.submitDeliveryCheck(deliveryCommand({
      idempotencyKey: "version-key",
      expectedVersion: 2,
    })), "VERSION_CONFLICT");
    expect(repository.createDeliveryCheck).not.toHaveBeenCalled();
  });

  it("stores the canonical delivery tuple, server reviewer snapshot, evidence, and max plus one revision", async () => {
    const cell = REPRESENTATIVE_DELIVERY_CELLS[0];
    const repository = repositoryDouble(aggregate({
      deliveryChecks: [{
        id: "delivery-old",
        ...cell,
        stale: false,
        revision: 2,
        role: "DELIVERY_REVIEWER",
        reviewerUserId: DELIVERY_ID,
        reviewerCode: "DELIVERY_01",
        result: "NEEDS_CHANGES",
        checklistJson: {},
        note: "Sửa.",
        verifiedEvidenceCount: 0,
        submittedAt: NOW,
      }],
    }));
    const upload = { ...verifiedUpload(), uploaderUserId: DELIVERY_ID };
    vi.mocked(repository.lockVerifiedUploadsForSubmission).mockResolvedValueOnce([upload]);
    const context = serviceWith(repository);

    await expect(context.service.submitDeliveryCheck(deliveryCommand())).resolves.toEqual({ revision: 3 });
    expect(repository.createDeliveryCheck).toHaveBeenCalledWith(context.tx, expect.objectContaining({
      sessionId: SESSION_ID,
      ...cell,
      revision: 3,
      role: "DELIVERY_REVIEWER",
      reviewerUserId: DELIVERY_ID,
      reviewerCode: "DELIVERY_01",
      reviewerDisplayName: `Display ${DELIVERY_ID}`,
      verifiedEvidenceCount: 1,
    }));
    expect(repository.createEvidenceRefs).toHaveBeenCalledWith(context.tx, {
      sessionId: SESSION_ID,
      questionReviewId: null,
      deliveryCheckId: "delivery-check-a",
      uploads: [upload],
    });
  });

  it("authorizes before replay and returns the original committed result without mutable checks", async () => {
    const repository = repositoryDouble();
    let stored: StoredIdempotencyResult | null = null;
    let reservedDigest = "";
    let reservedAction = "";
    let reservedSessionId: string | null = null;
    vi.mocked(repository.findIdempotency).mockImplementation(async () => stored);
    vi.mocked(repository.reserveIdempotency).mockImplementation(async (_tx, input) => {
      reservedAction = input.action;
      reservedSessionId = input.sessionId;
      reservedDigest = input.requestDigest;
    });
    vi.mocked(repository.completeIdempotency).mockImplementation(async (_tx, input) => {
      stored = {
        status: "COMPLETED",
        action: reservedAction,
        sessionId: reservedSessionId,
        requestDigest: reservedDigest,
        resultJson: input.resultJson,
      };
    });
    const context = serviceWith(repository);

    await expect(context.service.submitQuestionReview(questionCommand())).resolves.toEqual({ revision: 1 });
    vi.mocked(repository.lockSessionAggregate).mockResolvedValueOnce(aggregate({
      state: "FINALIZED",
      version: 99,
      assignments: [],
      finalizedAt: NOW,
    }));
    const locksBeforeReplay = vi.mocked(repository.lockSessionAggregate).mock.calls.length;
    const snapshotsBeforeReplay = context.readCanonicalSnapshot.mock.calls.length;

    await expect(context.service.submitQuestionReview(questionCommand())).resolves.toEqual({ revision: 1 });
    expect(context.authorizeAdmin).toHaveBeenCalledTimes(2);
    expect(repository.lockSessionAggregate).toHaveBeenCalledTimes(locksBeforeReplay);
    expect(context.readCanonicalSnapshot).toHaveBeenCalledTimes(snapshotsBeforeReplay);
  });

  it("returns only an idempotency conflict for a changed digest before mutable checks", async () => {
    const repository = repositoryDouble();
    let stored: StoredIdempotencyResult | null = null;
    let reservedDigest = "";
    let reservedAction = "";
    let reservedSessionId: string | null = null;
    vi.mocked(repository.findIdempotency).mockImplementation(async () => stored);
    vi.mocked(repository.reserveIdempotency).mockImplementation(async (_tx, input) => {
      reservedAction = input.action;
      reservedSessionId = input.sessionId;
      reservedDigest = input.requestDigest;
    });
    vi.mocked(repository.completeIdempotency).mockImplementation(async (_tx, input) => {
      stored = {
        status: "COMPLETED",
        action: reservedAction,
        sessionId: reservedSessionId,
        requestDigest: reservedDigest,
        resultJson: input.resultJson,
      };
    });
    const context = serviceWith(repository);

    await context.service.submitQuestionReview(questionCommand());
    const locksBeforeConflict = vi.mocked(repository.lockSessionAggregate).mock.calls.length;
    await expectCode(context.service.submitQuestionReview(questionCommand({ expectedVersion: 999 })), "IDEMPOTENCY_CONFLICT");
    expect(repository.lockSessionAggregate).toHaveBeenCalledTimes(locksBeforeConflict);
  });

  it.each([
    ["stored action", (stored: StoredIdempotencyResult) => ({ ...stored, action: "SUBMIT_DELIVERY_CHECK" })],
    ["stored non-null session", (stored: StoredIdempotencyResult) => ({ ...stored, sessionId: "another-session" })],
    ["stored null session", (stored: StoredIdempotencyResult) => ({ ...stored, sessionId: null })],
  ])("rejects a changed %s with the same digest before mutable checks", async (_label, changeIdentity) => {
    const repository = repositoryDouble();
    let stored: StoredIdempotencyResult | null = null;
    let reservation: { action: string; sessionId: string | null; requestDigest: string } | null = null;
    vi.mocked(repository.findIdempotency).mockImplementation(async () => stored);
    vi.mocked(repository.reserveIdempotency).mockImplementation(async (_tx, input) => {
      reservation = {
        action: input.action,
        sessionId: input.sessionId,
        requestDigest: input.requestDigest,
      };
    });
    vi.mocked(repository.completeIdempotency).mockImplementation(async (_tx, input) => {
      if (!reservation) throw new Error("missing test reservation");
      stored = {
        status: "COMPLETED",
        ...reservation,
        resultJson: input.resultJson,
      };
    });
    const context = serviceWith(repository);

    await context.service.submitQuestionReview(questionCommand());
    stored = changeIdentity(stored!);
    const locksBeforeConflict = vi.mocked(repository.lockSessionAggregate).mock.calls.length;
    const snapshotsBeforeConflict = context.readCanonicalSnapshot.mock.calls.length;

    await expectCode(context.service.submitQuestionReview(questionCommand()), "IDEMPOTENCY_CONFLICT");
    expect(repository.lockSessionAggregate).toHaveBeenCalledTimes(locksBeforeConflict);
    expect(context.readCanonicalSnapshot).toHaveBeenCalledTimes(snapshotsBeforeConflict);
  });

  it("rejects stored non-null session identity for a null-session create replay with the same digest", async () => {
    const repository = repositoryDouble();
    let stored: StoredIdempotencyResult | null = null;
    let reservation: { action: string; sessionId: string | null; requestDigest: string } | null = null;
    vi.mocked(repository.findIdempotency).mockImplementation(async () => stored);
    vi.mocked(repository.reserveIdempotency).mockImplementation(async (_tx, input) => {
      reservation = { action: input.action, sessionId: input.sessionId, requestDigest: input.requestDigest };
    });
    vi.mocked(repository.completeIdempotency).mockImplementation(async (_tx, input) => {
      if (!reservation) throw new Error("missing test reservation");
      stored = { status: "COMPLETED", ...reservation, resultJson: input.resultJson };
    });
    const context = serviceWith(repository);
    const command = { actorUserId: CREATOR_ID, idempotencyKey: "create-null-session-key" };

    await expect(context.service.createSession(command)).resolves.toEqual({ sessionId: SESSION_ID });
    stored = { ...stored!, sessionId: SESSION_ID };
    const snapshotsBeforeConflict = context.readCanonicalSnapshot.mock.calls.length;

    await expectCode(context.service.createSession(command), "IDEMPOTENCY_CONFLICT");
    expect(context.readCanonicalSnapshot).toHaveBeenCalledTimes(snapshotsBeforeConflict);
  });

  it("lets only the creator start and reruns readiness policy for ready and final transitions", async () => {
    let current = aggregate({ state: "DRAFT", version: 1 });
    const repository = repositoryDouble(current);
    vi.mocked(repository.lockSessionAggregate).mockImplementation(async () => current);
    vi.mocked(repository.transitionSessionState).mockImplementation(async (_tx, input) => {
      current = { ...current, state: input.state, version: current.version + 1, finalizedAt: input.state === "FINALIZED" ? input.at : null };
    });
    const context = serviceWith(repository);

    await expectCode(context.service.transitionSession({
      actorUserId: CONTENT_ID,
      sessionId: SESSION_ID,
      action: "START",
      expectedVersion: 1,
      idempotencyKey: "start-not-creator",
    }), "ASSIGNMENT_DENIED");

    await context.service.transitionSession({
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      action: "START",
      expectedVersion: 1,
      idempotencyKey: "start-key",
    });
    expect(current.state).toBe("IN_REVIEW");

    current = completeAggregate("IN_REVIEW", 2);
    await context.service.transitionSession({
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      action: "READY_FOR_SIGN_OFF",
      expectedVersion: 2,
      idempotencyKey: "ready-key",
    });
    expect(current.state).toBe("READY_FOR_SIGN_OFF");

    current = completeAggregate("READY_FOR_SIGN_OFF", 3);
    await context.service.transitionSession({
      actorUserId: CREATOR_ID,
      sessionId: SESSION_ID,
      action: "FINALIZED",
      expectedVersion: 3,
      idempotencyKey: "final-key",
    });
    expect(current.state).toBe("FINALIZED");
    expect(context.readCanonicalSnapshot).toHaveBeenCalledTimes(4);
  });

  it("keeps NEEDS_CHANGES and BLOCKED reviews blocking readiness", async () => {
    for (const result of ["NEEDS_CHANGES", "BLOCKED"] as const) {
      const current = completeAggregate("IN_REVIEW", 3);
      current.questionReviews[0] = { ...current.questionReviews[0], result, checklistJson: {}, note: "Cần sửa." };
      const repository = repositoryDouble(current);
      const context = serviceWith(repository);
      await expectCode(context.service.transitionSession({
        actorUserId: CREATOR_ID,
        sessionId: SESSION_ID,
        action: "READY_FOR_SIGN_OFF",
        expectedVersion: 3,
        idempotencyKey: `ready-${result}`,
      }), "CONTENT_REVIEW_INCOMPLETE");
    }
  });

  it("exports only the canonical finalized public registry and its SHA-256", async () => {
    const repository = repositoryDouble(completeAggregate("FINALIZED", 4));
    const context = serviceWith(repository);

    const result = await context.service.exportRegistry({ actorUserId: CREATOR_ID, sessionId: SESSION_ID });
    const text = new TextDecoder().decode(result.bytes);

    expect(result.sha256).toBe(createHash("sha256").update(result.bytes).digest("hex"));
    expect(JSON.parse(text)).toMatchObject({
      schemaVersion: 1,
      packId: "phase2-listening-pilot-001",
      reviewers: [
        { code: "CONTENT_01", role: "CONTENT_REVIEWER" },
        { code: "DELIVERY_01", role: "DELIVERY_REVIEWER" },
      ],
    });
    expect(text).not.toMatch(/"(?:reviewerUserId|checklist|note|objectPathname|transcript|answer)"\s*:/i);
  });

  it("rejects revoked authorization before idempotency and bounds dependency failures without logging secrets", async () => {
    const repository = repositoryDouble();
    const authContext = serviceWith(repository, {
      authorizeAdmin: async () => { throw new Error("SECRET_AUTH_SENTINEL"); },
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const authError = await expectCode(authContext.service.submitQuestionReview(questionCommand()), "DEPENDENCY_FAILURE");
    expect(authError.message).not.toContain("SECRET_AUTH_SENTINEL");
    expect(repository.findIdempotency).not.toHaveBeenCalled();

    const failingRepository = repositoryDouble();
    vi.mocked(failingRepository.lockSessionAggregate).mockRejectedValueOnce(new Error("DATABASE_SECRET_SENTINEL"));
    const dependencyContext = serviceWith(failingRepository);
    const dependencyError = await expectCode(
      dependencyContext.service.submitQuestionReview(questionCommand({ idempotencyKey: "dependency-key" })),
      "DEPENDENCY_FAILURE",
    );
    expect(dependencyError.message).not.toContain("DATABASE_SECRET_SENTINEL");
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
