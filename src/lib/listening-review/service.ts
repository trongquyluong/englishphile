import { createHash } from "node:crypto";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { isContentAdminIdentity } from "@/lib/auth/content-admin-policy";
import {
  ContentAdminTransactionAuthorizationError,
  requireContentAdminInTransaction,
} from "@/lib/auth/content-admin-transaction";
import { validateCompletedChecklist } from "@/lib/listening-review/checklists";
import { createListeningCreateDiagnostics, type ListeningCreateDiagnostics } from "@/lib/listening-review/create-diagnostics";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import type {
  ParsedAssignmentCommand,
  ParsedCreateSessionCommand,
  ParsedDeliveryCheckCommand,
  ParsedQuestionReviewCommand,
  ParsedTransitionCommand,
} from "@/lib/listening-review/input";
import type {
  LockedListeningReviewSession,
  ListeningReviewRepository,
  ListeningReviewSessionSummary,
  StoredIdempotencyResult,
  VerifiedEvidenceUpload,
} from "@/lib/listening-review/repository";
import {
  PrismaListeningReviewRepository,
} from "@/lib/listening-review/repository";
import {
  CanonicalListeningSnapshotError,
  readCanonicalListeningSnapshot,
  stableCanonicalJson,
} from "@/lib/listening-review/snapshot";
import {
  assertSessionTransition,
  projectPublicReviewRegistry,
  serializePublicReviewRegistry,
} from "@/lib/listening-review/state";
import type {
  CanonicalListeningSnapshot,
  ListeningReviewPolicyError,
  ReviewSessionState,
  ReviewRole,
} from "@/lib/listening-review/types";

const PACK_ID = "phase2-listening-pilot-001" as const;
const SHA_1 = /^[a-f0-9]{40}$/i;
const SHA_256 = /^[a-f0-9]{64}$/i;

export type ListeningReviewServiceErrorCode =
  | ListeningReviewPolicyError
  | "AUTHORIZATION_DENIED"
  | "IDEMPOTENCY_CONFLICT"
  | "SESSION_UNAVAILABLE"
  | "ASSIGNMENT_DENIED"
  | "REVIEWER_NOT_ADMIN"
  | "REVIEWER_NOT_ASSIGNED"
  | "QUESTION_UNAVAILABLE"
  | "DELIVERY_CELL_INVALID"
  | "CHECKLIST_INVALID"
  | "REVIEW_NOTE_REQUIRED"
  | "EVIDENCE_INVALID"
  | "SNAPSHOT_UNAVAILABLE"
  | "DEPENDENCY_FAILURE";

const SERVICE_ERROR_MESSAGE = "Không thể xử lý yêu cầu duyệt.";
const AUTHORIZATION_ERROR_MESSAGE = "Không có quyền truy cập.";

export class ListeningReviewServiceError extends Error {
  readonly code: ListeningReviewServiceErrorCode;

  constructor(code: ListeningReviewServiceErrorCode) {
    super(code === "AUTHORIZATION_DENIED" ? AUTHORIZATION_ERROR_MESSAGE : SERVICE_ERROR_MESSAGE);
    this.name = "ListeningReviewServiceError";
    this.code = code;
  }
}

type TransactionRunner = {
  $transaction<T>(callback: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
};

export type ListeningReviewServiceDependencies = {
  prisma: TransactionRunner;
  repository?: ListeningReviewRepository;
  authorizeAdmin?: typeof requireContentAdminInTransaction;
  readCanonicalSnapshot?: (diagnostics?: ListeningCreateDiagnostics) => Promise<CanonicalListeningSnapshot>;
  now?: () => Date;
  ownerEmail?: string | null;
};

type IdempotencyContext = {
  actorUserId: string;
  action: string;
  sessionId: string | null;
  idempotencyKey: string;
  request: unknown;
};

type IdempotencyDecision =
  | { replay: false; requestDigest: string }
  | { replay: true; stored: StoredIdempotencyResult };

export type ListeningReviewSessionListItem = {
  sessionId: string;
  state: ReviewSessionState;
  version: number;
  updatedAt: string;
  assignedRoles: readonly ReviewRole[];
  canManageLifecycle: boolean;
};

function fail(code: ListeningReviewServiceErrorCode): never {
  throw new ListeningReviewServiceError(code);
}

function requestDigest(input: IdempotencyContext): string {
  return createHash("sha256").update(stableCanonicalJson({
    action: input.action,
    sessionId: input.sessionId,
    request: input.request,
  }), "utf8").digest("hex");
}

function ownPlainRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  const keys = Object.keys(value);
  if (Reflect.ownKeys(value).length !== keys.length) return null;
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) return null;
  }
  return value as Record<string, unknown>;
}

function exactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record).sort((left, right) => left.localeCompare(right, "en"));
  const expected = [...keys].sort((left, right) => left.localeCompare(right, "en"));
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function replaySessionId(value: Prisma.JsonValue): { sessionId: string } {
  const record = ownPlainRecord(value);
  if (!record || !exactKeys(record, ["sessionId"]) || typeof record.sessionId !== "string" || record.sessionId.length === 0) {
    return fail("DEPENDENCY_FAILURE");
  }
  return { sessionId: record.sessionId };
}

function replayRevision(value: Prisma.JsonValue): { revision: number } {
  const record = ownPlainRecord(value);
  if (!record || !exactKeys(record, ["revision"]) || !Number.isSafeInteger(record.revision) || (record.revision as number) < 1) {
    return fail("DEPENDENCY_FAILURE");
  }
  return { revision: record.revision as number };
}

function replayVoid(value: Prisma.JsonValue): void {
  const record = ownPlainRecord(value);
  if (!record || !exactKeys(record, ["ok"]) || record.ok !== true) fail("DEPENDENCY_FAILURE");
}

function canonicalSnapshotAvailable(snapshot: CanonicalListeningSnapshot): boolean {
  if (snapshot.packId !== PACK_ID || !SHA_1.test(snapshot.gitCommitSha) || !SHA_256.test(snapshot.packHash)) return false;
  if (!Array.isArray(snapshot.questions) || snapshot.questions.length !== 8) return false;
  const questionIds = new Set<string>();
  for (const question of snapshot.questions) {
    if (!question || typeof question.questionId !== "string" || question.questionId.length === 0
      || questionIds.has(question.questionId) || !SHA_256.test(question.questionHash)) return false;
    questionIds.add(question.questionId);
  }
  return true;
}

function assertFreshSnapshot(
  session: LockedListeningReviewSession,
  currentSnapshot: CanonicalListeningSnapshot,
): void {
  if (!canonicalSnapshotAvailable(currentSnapshot)
    || session.packId !== PACK_ID
    || session.packHash !== currentSnapshot.packHash
    || session.gitCommitSha !== currentSnapshot.gitCommitSha) {
    fail("SNAPSHOT_STALE");
  }
  try {
    if (stableCanonicalJson(session.snapshotJson) !== stableCanonicalJson(currentSnapshot)) fail("SNAPSHOT_STALE");
  } catch (error) {
    if (error instanceof ListeningReviewServiceError) throw error;
    fail("SNAPSHOT_STALE");
  }
}

function requireSession(
  session: LockedListeningReviewSession | null,
): LockedListeningReviewSession {
  return session ?? fail("SESSION_UNAVAILABLE");
}

function requireVersion(session: LockedListeningReviewSession, expectedVersion: number): void {
  if (session.version !== expectedVersion) fail("VERSION_CONFLICT");
}

function requireSubmissionState(session: LockedListeningReviewSession): void {
  if (session.state !== "IN_REVIEW") fail("STATE_TRANSITION_DENIED");
}

function iso(value: Date | string): string {
  if (value instanceof Date && Number.isFinite(value.valueOf())) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  return fail("DEPENDENCY_FAILURE");
}

function toPolicySession(session: LockedListeningReviewSession) {
  const contentAssignment = session.assignments.find((assignment) => assignment.role === "CONTENT_REVIEWER");
  const deliveryAssignment = session.assignments.find((assignment) => assignment.role === "DELIVERY_REVIEWER");
  return {
    state: session.state,
    version: session.version,
    snapshot: session.snapshotJson,
    assignedContentReviewerUserId: contentAssignment?.reviewerUserId ?? null,
    assignedContentReviewerCode: contentAssignment?.reviewerCode ?? null,
    assignedDeliveryReviewerUserId: deliveryAssignment?.reviewerUserId ?? null,
    assignedDeliveryReviewerCode: deliveryAssignment?.reviewerCode ?? null,
    questionReviewRevisions: session.questionReviews.map((review) => ({
      questionId: review.questionId,
      questionHash: review.questionHash,
      revision: review.revision,
      role: review.role,
      reviewerUserId: review.reviewerUserId,
      reviewerCode: review.reviewerCode,
      result: review.result,
      checklist: review.checklistJson,
      note: review.note,
      verifiedEvidenceCount: review.verifiedEvidenceCount,
      submittedAt: iso(review.submittedAt),
    })),
    deliveryCheckRevisions: session.deliveryChecks.map((check) => ({
      cellKey: check.cellKey,
      assetId: check.assetId,
      questionType: check.questionType,
      flow: check.flow,
      browser: check.browser,
      operatingSystem: check.operatingSystem,
      deviceClass: check.deviceClass,
      environment: check.environment,
      assistiveTechnology: check.assistiveTechnology,
      stale: check.stale,
      revision: check.revision,
      role: check.role,
      reviewerUserId: check.reviewerUserId,
      reviewerCode: check.reviewerCode,
      result: check.result,
      checklist: check.checklistJson,
      note: check.note,
      verifiedEvidenceCount: check.verifiedEvidenceCount,
      submittedAt: iso(check.submittedAt),
    })),
    finalizedAt: session.finalizedAt ? iso(session.finalizedAt) : null,
  };
}

function transitionState(action: ParsedTransitionCommand["action"]): ReviewSessionState {
  switch (action) {
    case "START": return "IN_REVIEW";
    case "READY_FOR_SIGN_OFF": return "READY_FOR_SIGN_OFF";
    case "FINALIZED": return "FINALIZED";
    case "VOID": return "VOID";
  }
}

function noteIsValid(result: "PASS" | "NEEDS_CHANGES" | "BLOCKED", note: string | null): boolean {
  return result === "PASS" || (typeof note === "string" && note.trim().length > 0);
}

function validateExactEvidence(
  actorUserId: string,
  uploadIds: readonly string[],
  uploads: readonly VerifiedEvidenceUpload[],
): void {
  if (new Set(uploadIds).size !== uploadIds.length || uploads.length !== uploadIds.length) fail("EVIDENCE_INVALID");
  const expected = [...uploadIds].sort((left, right) => left.localeCompare(right, "en"));
  const actual = uploads.map((upload) => upload.id).sort((left, right) => left.localeCompare(right, "en"));
  if (actual.some((id, index) => id !== expected[index]) || uploads.some((upload) => upload.uploaderUserId !== actorUserId)) {
    fail("EVIDENCE_INVALID");
  }
}

function projectSessionListItem(
  session: ListeningReviewSessionSummary,
  actorUserId: string,
): ListeningReviewSessionListItem {
  if (!session.id || session.id.length > 128
    || !Number.isSafeInteger(session.version) || session.version < 0
    || !Number.isFinite(new Date(session.updatedAt).valueOf())) fail("DEPENDENCY_FAILURE");
  return {
    sessionId: session.id,
    state: session.state,
    version: session.version,
    updatedAt: session.updatedAt,
    assignedRoles: session.assignments.map((assignment) => assignment.role),
    canManageLifecycle: session.creatorUserId === actorUserId,
  };
}

export class ListeningReviewService {
  private readonly repository: ListeningReviewRepository;
  private readonly authorizeAdmin: typeof requireContentAdminInTransaction;
  private readonly readCanonicalSnapshot: (diagnostics?: ListeningCreateDiagnostics) => Promise<CanonicalListeningSnapshot>;
  private readonly now: () => Date;
  private readonly ownerEmail: string | null | undefined;

  constructor(private readonly dependencies: ListeningReviewServiceDependencies) {
    this.repository = dependencies.repository ?? new PrismaListeningReviewRepository();
    this.authorizeAdmin = dependencies.authorizeAdmin ?? requireContentAdminInTransaction;
    this.readCanonicalSnapshot = dependencies.readCanonicalSnapshot ?? ((diagnostics) => readCanonicalListeningSnapshot({ diagnostics }));
    this.now = dependencies.now ?? (() => new Date());
    this.ownerEmail = dependencies.ownerEmail ?? process.env.OWNER_EMAIL;
  }

  private async transaction<T>(callback: (tx: Prisma.TransactionClient) => Promise<T>, diagnostics?: ListeningCreateDiagnostics): Promise<T> {
    let entered = false;
    let completed = false;
    try {
      return await this.dependencies.prisma.$transaction(async (tx) => {
        entered = true;
        const result = await callback(tx);
        completed = true;
        return result;
      });
    } catch (error) {
      diagnostics?.failure(!entered ? "TRANSACTION_START" : completed ? "TRANSACTION_COMMIT" : "SESSION_CREATION", error);
      if (error instanceof ListeningReviewServiceError) throw error;
      if (error instanceof ContentAdminTransactionAuthorizationError) fail("AUTHORIZATION_DENIED");
      if (error instanceof CanonicalListeningSnapshotError) fail("SNAPSHOT_UNAVAILABLE");
      fail("DEPENDENCY_FAILURE");
    }
  }

  private async authorizeAndCheckIdempotency(
    tx: Prisma.TransactionClient,
    input: IdempotencyContext,
    diagnostics?: ListeningCreateDiagnostics,
  ): Promise<IdempotencyDecision> {
    const authorize = () => this.authorizeAdmin(tx, input.actorUserId);
    if (diagnostics) await diagnostics.run("ADMIN_AUTHORIZATION", authorize);
    else await authorize();
    const lookup = async (): Promise<IdempotencyDecision> => {
      const digest = requestDigest(input);
      const stored = await this.repository.findIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
      });
      if (!stored) return { replay: false, requestDigest: digest };
      if (stored.action !== input.action
        || stored.sessionId !== input.sessionId
        || stored.requestDigest !== digest) {
        fail("IDEMPOTENCY_CONFLICT");
      }
      return { replay: true, stored };
    };
    return diagnostics ? diagnostics.run("IDEMPOTENCY_LOOKUP", lookup) : lookup();
  }

  private async currentSnapshot(): Promise<CanonicalListeningSnapshot> {
    const current = await this.readCanonicalSnapshot();
    if (!canonicalSnapshotAvailable(current)) fail("SNAPSHOT_UNAVAILABLE");
    return current;
  }

  private async currentAdminIdentity(tx: Prisma.TransactionClient, actorUserId: string) {
    const identity = await this.repository.getUserIdentity(tx, { userId: actorUserId });
    if (!identity || !isContentAdminIdentity(identity, this.ownerEmail)) fail("REVIEWER_NOT_ADMIN");
    return identity;
  }

  async listSessions(input: { actorUserId: string }): Promise<{
    sessions: readonly ListeningReviewSessionListItem[];
    truncated: boolean;
  }> {
    return this.transaction(async (tx) => {
      await this.authorizeAdmin(tx, input.actorUserId);
      const result = await this.repository.listSessions(tx);
      return {
        sessions: result.items.map((session) => projectSessionListItem(session, input.actorUserId)),
        truncated: result.truncated,
      };
    });
  }

  async createSession(
    input: ParsedCreateSessionCommand & { actorUserId: string },
    diagnostics: ListeningCreateDiagnostics = createListeningCreateDiagnostics(),
  ): Promise<{ sessionId: string }> {
    const result = await this.transaction(async (tx) => {
      diagnostics.emit("TRANSACTION_START", true);
      const idempotency = await this.authorizeAndCheckIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "CREATE_SESSION",
        sessionId: null,
        idempotencyKey: input.idempotencyKey,
        request: {},
      }, diagnostics);
      if (idempotency.replay) {
        const replay = replaySessionId(idempotency.stored.resultJson);
        return replay;
      }

      const snapshot = await diagnostics.run("SNAPSHOT_CONSTRUCTION", () => this.readCanonicalSnapshot(diagnostics));
      await diagnostics.run("EIGHT_QUESTION_VALIDATION", async () => {
        if (!canonicalSnapshotAvailable(snapshot)) fail("SNAPSHOT_UNAVAILABLE");
      });
      await diagnostics.run("IDEMPOTENCY_WRITE", () => this.repository.reserveIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "CREATE_SESSION",
        sessionId: null,
        idempotencyKey: input.idempotencyKey,
        requestDigest: idempotency.requestDigest,
      }));
      const result = await diagnostics.run("SESSION_CREATION", () => this.repository.createSessionRecord(tx, {
        creatorUserId: input.actorUserId,
        snapshot,
      }));
      await diagnostics.run("IDEMPOTENCY_COMPLETION", () => this.repository.completeIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
        resultJson: result,
      }));
      return result;
    }, diagnostics);
    diagnostics.emit("TRANSACTION_COMMIT", true);
    return result;
  }

  async assignReviewer(
    input: ParsedAssignmentCommand & { actorUserId: string },
  ): Promise<void> {
    return this.transaction(async (tx) => {
      const idempotency = await this.authorizeAndCheckIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "ASSIGN_REVIEWER",
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        request: {
          role: input.role,
          reviewerUserId: input.reviewerUserId,
          reviewerCode: input.reviewerCode,
          expectedVersion: input.expectedVersion,
        },
      });
      if (idempotency.replay) return replayVoid(idempotency.stored.resultJson);

      const session = requireSession(await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId }));
      const currentSnapshot = await this.currentSnapshot();
      assertFreshSnapshot(session, currentSnapshot);
      if (session.creatorUserId !== input.actorUserId) fail("ASSIGNMENT_DENIED");
      requireVersion(session, input.expectedVersion);
      if (session.state !== "DRAFT") fail("STATE_TRANSITION_DENIED");

      const otherAssignment = session.assignments.find((assignment) => assignment.role !== input.role);
      if (otherAssignment && (
        otherAssignment.reviewerUserId === input.reviewerUserId
        || otherAssignment.reviewerCode === input.reviewerCode
      )) fail("REVIEWERS_NOT_DISTINCT");

      try {
        await this.authorizeAdmin(tx, input.reviewerUserId);
      } catch {
        fail("REVIEWER_NOT_ADMIN");
      }
      await this.currentAdminIdentity(tx, input.reviewerUserId);

      await this.repository.reserveIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "ASSIGN_REVIEWER",
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        requestDigest: idempotency.requestDigest,
      });
      await this.repository.upsertAssignment(tx, {
        sessionId: input.sessionId,
        role: input.role,
        reviewerUserId: input.reviewerUserId,
        reviewerCode: input.reviewerCode,
        assignedByUserId: input.actorUserId,
      });
      await this.repository.incrementSessionVersion(tx, { sessionId: input.sessionId });
      await this.repository.completeIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
        resultJson: { ok: true },
      });
    });
  }

  async transitionSession(
    input: ParsedTransitionCommand & { actorUserId: string },
  ): Promise<void> {
    return this.transaction(async (tx) => {
      const idempotency = await this.authorizeAndCheckIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: `TRANSITION_${input.action}`,
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        request: { action: input.action, expectedVersion: input.expectedVersion },
      });
      if (idempotency.replay) return replayVoid(idempotency.stored.resultJson);

      const session = requireSession(await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId }));
      const currentSnapshot = await this.currentSnapshot();
      assertFreshSnapshot(session, currentSnapshot);
      if (session.creatorUserId !== input.actorUserId) fail("ASSIGNMENT_DENIED");

      const state = transitionState(input.action);
      const transition = assertSessionTransition({
        session: toPolicySession(session),
        to: state,
        currentSnapshot,
        expectedVersion: input.expectedVersion,
        voidAuthorized: input.action === "VOID",
      });
      if (!transition.ok) fail(transition.code);

      await this.repository.reserveIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: `TRANSITION_${input.action}`,
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        requestDigest: idempotency.requestDigest,
      });
      await this.repository.transitionSessionState(tx, {
        sessionId: input.sessionId,
        state: transition.nextState,
        actorUserId: input.actorUserId,
        at: this.now(),
      });
      await this.repository.completeIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
        resultJson: { ok: true },
      });
    });
  }

  async submitQuestionReview(
    input: ParsedQuestionReviewCommand & { actorUserId: string },
  ): Promise<{ revision: number }> {
    return this.transaction(async (tx) => {
      const idempotency = await this.authorizeAndCheckIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "SUBMIT_QUESTION_REVIEW",
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        request: {
          questionId: input.questionId,
          result: input.result,
          checklist: input.checklist,
          note: input.note,
          verifiedUploadIds: input.verifiedUploadIds,
          expectedVersion: input.expectedVersion,
        },
      });
      if (idempotency.replay) return replayRevision(idempotency.stored.resultJson);

      const session = requireSession(await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId }));
      const currentSnapshot = await this.currentSnapshot();
      assertFreshSnapshot(session, currentSnapshot);
      requireVersion(session, input.expectedVersion);
      requireSubmissionState(session);

      const assignment = session.assignments.find((value) => value.role === "CONTENT_REVIEWER");
      if (!assignment || assignment.reviewerUserId !== input.actorUserId) fail("REVIEWER_NOT_ASSIGNED");
      const identity = await this.currentAdminIdentity(tx, input.actorUserId);
      const question = currentSnapshot.questions.find((value) => value.questionId === input.questionId);
      if (!question) fail("QUESTION_UNAVAILABLE");

      const checklist = validateCompletedChecklist("CONTENT", { result: input.result, checklist: input.checklist });
      if (!checklist.ok) fail("CHECKLIST_INVALID");
      if (!noteIsValid(input.result, input.note)) fail("REVIEW_NOTE_REQUIRED");
      if (input.result === "PASS" && input.verifiedUploadIds.length === 0) fail("REQUIRED_EVIDENCE_MISSING");

      const uploads = await this.repository.lockVerifiedUploadsForSubmission(tx, {
        sessionId: input.sessionId,
        actorUserId: input.actorUserId,
        targetKind: "QUESTION",
        targetKey: question.questionId,
        uploadIds: input.verifiedUploadIds,
      });
      validateExactEvidence(input.actorUserId, input.verifiedUploadIds, uploads);

      const revision = session.questionReviews
        .filter((review) => review.questionId === question.questionId)
        .reduce((maximum, review) => Math.max(maximum, review.revision), 0) + 1;

      await this.repository.reserveIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "SUBMIT_QUESTION_REVIEW",
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        requestDigest: idempotency.requestDigest,
      });
      const decision = await this.repository.createQuestionReview(tx, {
        sessionId: input.sessionId,
        questionId: question.questionId,
        questionHash: question.questionHash,
        revision,
        role: "CONTENT_REVIEWER",
        reviewerUserId: input.actorUserId,
        reviewerCode: assignment.reviewerCode,
        reviewerDisplayName: identity.displayName,
        result: input.result,
        checklistJson: checklist.checklist as Prisma.JsonValue,
        note: input.note,
        verifiedEvidenceCount: uploads.length,
        submittedAt: this.now(),
      });
      await this.repository.createEvidenceRefs(tx, {
        sessionId: input.sessionId,
        questionReviewId: decision.reviewId,
        deliveryCheckId: null,
        uploads,
      });
      await this.repository.incrementSessionVersion(tx, { sessionId: input.sessionId });
      const result = { revision };
      await this.repository.completeIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
        resultJson: result,
      });
      return result;
    });
  }

  async submitDeliveryCheck(
    input: ParsedDeliveryCheckCommand & { actorUserId: string },
  ): Promise<{ revision: number }> {
    return this.transaction(async (tx) => {
      const idempotency = await this.authorizeAndCheckIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "SUBMIT_DELIVERY_CHECK",
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        request: {
          cellKey: input.cellKey,
          assetId: input.assetId,
          questionType: input.questionType,
          flow: input.flow,
          browser: input.browser,
          operatingSystem: input.operatingSystem,
          deviceClass: input.deviceClass,
          environment: input.environment,
          assistiveTechnology: input.assistiveTechnology,
          result: input.result,
          checklist: input.checklist,
          note: input.note,
          verifiedUploadIds: input.verifiedUploadIds,
          expectedVersion: input.expectedVersion,
        },
      });
      if (idempotency.replay) return replayRevision(idempotency.stored.resultJson);

      const session = requireSession(await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId }));
      const currentSnapshot = await this.currentSnapshot();
      assertFreshSnapshot(session, currentSnapshot);
      requireVersion(session, input.expectedVersion);
      requireSubmissionState(session);

      const assignment = session.assignments.find((value) => value.role === "DELIVERY_REVIEWER");
      if (!assignment || assignment.reviewerUserId !== input.actorUserId) fail("REVIEWER_NOT_ASSIGNED");
      const identity = await this.currentAdminIdentity(tx, input.actorUserId);

      const cell = REPRESENTATIVE_DELIVERY_CELLS.find((candidate) => candidate.cellKey === input.cellKey);
      const tupleKeys = [
        "assetId", "questionType", "flow", "browser", "operatingSystem",
        "deviceClass", "environment", "assistiveTechnology",
      ] as const;
      if (!cell || tupleKeys.some((key) => cell[key] !== input[key])) fail("DELIVERY_CELL_INVALID");

      const checklist = validateCompletedChecklist("DELIVERY", { result: input.result, checklist: input.checklist });
      if (!checklist.ok) fail("CHECKLIST_INVALID");
      if (!noteIsValid(input.result, input.note)) fail("REVIEW_NOTE_REQUIRED");
      if (input.result === "PASS" && input.verifiedUploadIds.length === 0) fail("REQUIRED_EVIDENCE_MISSING");

      const uploads = await this.repository.lockVerifiedUploadsForSubmission(tx, {
        sessionId: input.sessionId,
        actorUserId: input.actorUserId,
        targetKind: "DELIVERY",
        targetKey: cell.cellKey,
        uploadIds: input.verifiedUploadIds,
      });
      validateExactEvidence(input.actorUserId, input.verifiedUploadIds, uploads);
      const revision = session.deliveryChecks
        .filter((check) => check.cellKey === cell.cellKey)
        .reduce((maximum, check) => Math.max(maximum, check.revision), 0) + 1;

      await this.repository.reserveIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: "SUBMIT_DELIVERY_CHECK",
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        requestDigest: idempotency.requestDigest,
      });
      const decision = await this.repository.createDeliveryCheck(tx, {
        sessionId: input.sessionId,
        ...cell,
        stale: false,
        revision,
        role: "DELIVERY_REVIEWER",
        reviewerUserId: input.actorUserId,
        reviewerCode: assignment.reviewerCode,
        reviewerDisplayName: identity.displayName,
        result: input.result,
        checklistJson: checklist.checklist as Prisma.JsonValue,
        note: input.note,
        verifiedEvidenceCount: uploads.length,
        submittedAt: this.now(),
      });
      await this.repository.createEvidenceRefs(tx, {
        sessionId: input.sessionId,
        questionReviewId: null,
        deliveryCheckId: decision.deliveryCheckId,
        uploads,
      });
      await this.repository.incrementSessionVersion(tx, { sessionId: input.sessionId });
      const result = { revision };
      await this.repository.completeIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
        resultJson: result,
      });
      return result;
    });
  }

  async exportRegistry(
    input: { actorUserId: string; sessionId: string },
  ): Promise<{ bytes: Uint8Array; sha256: string }> {
    return this.transaction(async (tx) => {
      await this.authorizeAdmin(tx, input.actorUserId);
      const session = requireSession(await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId }));
      const currentSnapshot = await this.currentSnapshot();
      assertFreshSnapshot(session, currentSnapshot);
      const registry = projectPublicReviewRegistry({
        session: toPolicySession(session),
        currentSnapshot,
      });
      const bytes = new TextEncoder().encode(serializePublicReviewRegistry(registry));
      return {
        bytes,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      };
    });
  }
}

/** Keeps route/page adapters out of the persistence boundary. */
export function createListeningReviewService(): ListeningReviewService {
  return new ListeningReviewService({ prisma });
}
