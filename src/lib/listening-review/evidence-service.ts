import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { Prisma } from "@prisma/client";

import {
  ContentAdminTransactionAuthorizationError,
  requireContentAdminInTransaction,
} from "@/lib/auth/content-admin-transaction";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import {
  assertEvidencePathnameMatchesMime,
  createEvidencePathname,
  EVIDENCE_LIMIT_BYTES,
  EvidencePolicyError,
  verifyEvidenceStream,
} from "@/lib/listening-review/evidence-policy";
import type { PrivateEvidenceStore } from "@/lib/listening-review/evidence-store";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import type {
  AllowedEvidenceMime,
  ParsedUploadIntentCommand,
} from "@/lib/listening-review/input";
import type {
  ListeningReviewRepository,
  LockedListeningReviewSession,
} from "@/lib/listening-review/repository";
import { PrismaListeningReviewRepository } from "@/lib/listening-review/repository";
import { stableCanonicalJson } from "@/lib/listening-review/snapshot";
import type {
  EvidenceKind,
  EvidenceMimeType,
  RetentionStatus,
  ReviewRole,
  ReviewSessionState,
} from "@/lib/listening-review/types";

const UPLOAD_LIFETIME_MS = 10 * 60 * 1000;
const ORPHAN_MINIMUM_AGE_MS = 24 * 60 * 60 * 1000;
const UPLOAD_ACTION = "CREATE_EVIDENCE_UPLOAD";

type EvidenceUploadStatus = "PENDING" | "READY_FOR_VERIFICATION" | "VERIFIED" | "REJECTED" | "ORPHANED";

export type EvidenceServiceErrorCode =
  | "EVIDENCE_UPLOAD_DENIED"
  | "EVIDENCE_UPLOAD_EXPIRED"
  | "EVIDENCE_UPLOAD_INVALID"
  | "EVIDENCE_NOT_FOUND"
  | "EVIDENCE_STORE_UNAVAILABLE";

export type UploadIntentResult = {
  uploadId: string;
  pathname: string;
  clientPayload: { uploadId: string };
  expiresAt: string;
  acceptedMimeType: AllowedEvidenceMime;
  maxBytes: number;
};

export type IssuedBrowserUploadDto = Pick<
  UploadIntentResult,
  "uploadId" | "pathname" | "expiresAt" | "acceptedMimeType" | "maxBytes"
>;

export type UploadVerificationResult =
  | { kind: "VERIFIED"; uploadId: string }
  | { kind: "REJECTED"; code: EvidenceServiceErrorCode };

export type UploadCallbackResult =
  | { kind: "READY_FOR_VERIFICATION"; uploadId: string }
  | { kind: "REJECTED"; code: EvidenceServiceErrorCode };

export type RetentionCandidate = {
  uploadId: string;
  action: "ORPHAN_CLEANUP" | "BINARY_PURGE";
  eligibleAt: string;
};

export class ListeningEvidenceServiceError extends Error {
  readonly code: EvidenceServiceErrorCode;

  constructor(code: EvidenceServiceErrorCode) {
    super(code === "EVIDENCE_UPLOAD_DENIED"
      ? "Không có quyền truy cập bằng chứng duyệt."
      : "Không thể xử lý bằng chứng duyệt.");
    this.name = "ListeningEvidenceServiceError";
    this.code = code;
  }
}

export type StoredEvidenceUpload = {
  id: string;
  sessionId: string;
  targetQuestionId: string | null;
  targetCellKey: string | null;
  objectPathname: string;
  expectedKind: EvidenceKind;
  expectedMimeType: string;
  maxBytes: number;
  uploaderUserId: string;
  expiresAt: Date;
  status: EvidenceUploadStatus;
  readyDeclaredMimeType: string | null;
  readyDeclaredByteLength: number | null;
  readyAt: Date | null;
  verifiedKind: EvidenceKind | null;
  verifiedMimeType: string | null;
  verifiedByteLength: number | null;
  verifiedSha256: string | null;
  verifiedAt: Date | null;
  retentionStatus: RetentionStatus;
  createdAt: Date;
};

export type StoredEvidenceForRead = {
  evidenceId: string;
  sessionId: string;
  uploadId: string;
  objectPathname: string;
  uploadTargetKind: "QUESTION" | "DELIVERY";
  uploadTargetKey: string;
  revisionTargetKind: "QUESTION" | "DELIVERY";
  revisionTargetKey: string;
  revisionReviewerUserId: string;
  revisionRole: ReviewRole;
  mimeType: string;
  byteLength: number;
  sha256: string;
  retentionStatus: RetentionStatus;
  uploadStatus: EvidenceUploadStatus;
  uploadRetentionStatus: RetentionStatus;
};

export type RetentionLifecycleRow = {
  uploadId: string;
  createdAt: Date;
  expiresAt: Date;
  verifiedAt: Date | null;
  uploadStatus: EvidenceUploadStatus;
  uploadRetentionStatus: RetentionStatus;
  evidenceRefId: string | null;
  evidenceRetentionStatus: RetentionStatus | null;
  sessionState: ReviewSessionState;
  terminalAt: Date | null;
};

type UploadStatusChanges = {
  status: "VERIFIED" | "REJECTED" | "ORPHANED";
  verifiedKind?: EvidenceKind;
  verifiedMimeType?: EvidenceMimeType;
  verifiedByteLength?: number;
  verifiedSha256?: string;
  verifiedAt?: Date;
};

export interface ListeningEvidenceLifecycleRepository {
  createUpload(tx: Prisma.TransactionClient, input: StoredEvidenceUpload): Promise<void>;
  findUploadParent(
    tx: Prisma.TransactionClient,
    input: { uploadId: string },
  ): Promise<{ sessionId: string } | null>;
  lockUpload(
    tx: Prisma.TransactionClient,
    input: { uploadId: string },
  ): Promise<StoredEvidenceUpload | null>;
  transitionCompletedCallback(
    tx: Prisma.TransactionClient,
    input: {
      uploadId: string;
      pathname: string;
      declaredMimeType: string;
      declaredByteLength: number;
      now: Date;
    },
  ): Promise<"READY" | "REPLAY" | "EXPIRED" | "INVALID">;
  updateUploadFromStatus(
    tx: Prisma.TransactionClient,
    input: {
      uploadId: string;
      expectedStatus: "PENDING" | "READY_FOR_VERIFICATION";
      changes: UploadStatusChanges;
    },
  ): Promise<boolean>;
  findEvidenceForRead(
    tx: Prisma.TransactionClient,
    input: { evidenceId: string },
  ): Promise<StoredEvidenceForRead | null>;
  listRetentionRows(tx: Prisma.TransactionClient): Promise<readonly RetentionLifecycleRow[]>;
}

type LockedUploadRow = StoredEvidenceUpload;

export class PrismaListeningEvidenceLifecycleRepository implements ListeningEvidenceLifecycleRepository {
  async createUpload(tx: Prisma.TransactionClient, input: StoredEvidenceUpload): Promise<void> {
    await tx.listeningEvidenceUpload.create({
      data: {
        id: input.id,
        sessionId: input.sessionId,
        targetQuestionId: input.targetQuestionId,
        targetCellKey: input.targetCellKey,
        objectPathname: input.objectPathname,
        expectedKind: input.expectedKind,
        expectedMimeType: input.expectedMimeType,
        maxBytes: input.maxBytes,
        uploaderUserId: input.uploaderUserId,
        expiresAt: input.expiresAt,
        status: input.status,
        retentionStatus: input.retentionStatus,
        createdAt: input.createdAt,
      },
      select: { id: true },
    });
  }

  async findUploadParent(
    tx: Prisma.TransactionClient,
    input: { uploadId: string },
  ): Promise<{ sessionId: string } | null> {
    return tx.listeningEvidenceUpload.findUnique({
      where: { id: input.uploadId },
      select: { sessionId: true },
    });
  }

  async lockUpload(
    tx: Prisma.TransactionClient,
    input: { uploadId: string },
  ): Promise<StoredEvidenceUpload | null> {
    const rows = await tx.$queryRaw<LockedUploadRow[]>`
      SELECT "id", "sessionId", "targetQuestionId", "targetCellKey", "objectPathname",
             "expectedKind", "expectedMimeType", "maxBytes", "uploaderUserId", "expiresAt",
             "status", "readyDeclaredMimeType", "readyDeclaredByteLength", "readyAt",
             "verifiedKind", "verifiedMimeType", "verifiedByteLength",
             "verifiedSha256", "verifiedAt", "retentionStatus", "createdAt"
      FROM "ListeningEvidenceUpload"
      WHERE "id" = ${input.uploadId}
      FOR UPDATE
    `;
    return rows[0] ?? null;
  }

  async transitionCompletedCallback(
    tx: Prisma.TransactionClient,
    input: {
      uploadId: string;
      pathname: string;
      declaredMimeType: string;
      declaredByteLength: number;
      now: Date;
    },
  ): Promise<"READY" | "REPLAY" | "EXPIRED" | "INVALID"> {
    const transitioned = await tx.listeningEvidenceUpload.updateMany({
      where: {
        id: input.uploadId,
        objectPathname: input.pathname,
        expectedMimeType: input.declaredMimeType,
        maxBytes: { gte: input.declaredByteLength },
        expiresAt: { gt: input.now },
        status: "PENDING",
      },
      data: {
        status: "READY_FOR_VERIFICATION",
        readyDeclaredMimeType: input.declaredMimeType,
        readyDeclaredByteLength: input.declaredByteLength,
        readyAt: input.now,
      },
    });
    if (transitioned.count === 1) return "READY";

    const existing = await tx.listeningEvidenceUpload.findUnique({
      where: { id: input.uploadId },
      select: {
        objectPathname: true,
        expectedMimeType: true,
        maxBytes: true,
        expiresAt: true,
        status: true,
        readyDeclaredMimeType: true,
        readyDeclaredByteLength: true,
        readyAt: true,
      },
    });
    if (!existing
      || existing.objectPathname !== input.pathname
      || existing.expectedMimeType !== input.declaredMimeType
      || input.declaredByteLength > existing.maxBytes) return "INVALID";
    if (existing.status === "READY_FOR_VERIFICATION"
      && existing.readyDeclaredMimeType === input.declaredMimeType
      && existing.readyDeclaredByteLength === input.declaredByteLength
      && validDate(existing.readyAt as Date)) return "REPLAY";
    return existing.status === "PENDING" && existing.expiresAt.valueOf() <= input.now.valueOf()
      ? "EXPIRED"
      : "INVALID";
  }

  async updateUploadFromStatus(
    tx: Prisma.TransactionClient,
    input: {
      uploadId: string;
      expectedStatus: "PENDING" | "READY_FOR_VERIFICATION";
      changes: UploadStatusChanges;
    },
  ): Promise<boolean> {
    const result = await tx.listeningEvidenceUpload.updateMany({
      where: { id: input.uploadId, status: input.expectedStatus },
      data: input.changes,
    });
    return result.count === 1;
  }

  async findEvidenceForRead(
    tx: Prisma.TransactionClient,
    input: { evidenceId: string },
  ): Promise<StoredEvidenceForRead | null> {
    const row = await tx.listeningEvidenceRef.findUnique({
      where: { id: input.evidenceId },
      select: {
        id: true,
        sessionId: true,
        uploadId: true,
        objectPathname: true,
        mimeType: true,
        byteLength: true,
        sha256: true,
        retentionStatus: true,
        upload: {
          select: {
            status: true,
            retentionStatus: true,
            targetQuestionId: true,
            targetCellKey: true,
          },
        },
        questionReview: {
          select: {
            questionId: true,
            reviewerUserId: true,
            role: true,
          },
        },
        deliveryCheck: {
          select: {
            cellKey: true,
            reviewerUserId: true,
            role: true,
          },
        },
      },
    });
    if (!row) return null;
    const storedTarget = row.upload.targetQuestionId !== null && row.upload.targetCellKey === null
      ? { kind: "QUESTION" as const, key: row.upload.targetQuestionId }
      : row.upload.targetQuestionId === null && row.upload.targetCellKey !== null
        ? { kind: "DELIVERY" as const, key: row.upload.targetCellKey }
        : null;
    const revisionTarget = row.questionReview !== null && row.deliveryCheck === null
      ? {
          kind: "QUESTION" as const,
          key: row.questionReview.questionId,
          reviewerUserId: row.questionReview.reviewerUserId,
          role: row.questionReview.role,
        }
      : row.questionReview === null && row.deliveryCheck !== null
        ? {
            kind: "DELIVERY" as const,
            key: row.deliveryCheck.cellKey,
            reviewerUserId: row.deliveryCheck.reviewerUserId,
            role: row.deliveryCheck.role,
          }
        : null;
    if (!storedTarget || !revisionTarget) return null;
    return {
      evidenceId: row.id,
      sessionId: row.sessionId,
      uploadId: row.uploadId,
      objectPathname: row.objectPathname,
      uploadTargetKind: storedTarget.kind,
      uploadTargetKey: storedTarget.key,
      revisionTargetKind: revisionTarget.kind,
      revisionTargetKey: revisionTarget.key,
      revisionReviewerUserId: revisionTarget.reviewerUserId,
      revisionRole: revisionTarget.role,
      mimeType: row.mimeType,
      byteLength: row.byteLength,
      sha256: row.sha256,
      retentionStatus: row.retentionStatus,
      uploadStatus: row.upload.status,
      uploadRetentionStatus: row.upload.retentionStatus,
    };
  }

  async listRetentionRows(tx: Prisma.TransactionClient): Promise<readonly RetentionLifecycleRow[]> {
    const rows = await tx.listeningEvidenceUpload.findMany({
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
        verifiedAt: true,
        status: true,
        retentionStatus: true,
        evidenceRefs: {
          select: { id: true, retentionStatus: true },
          orderBy: { id: "asc" },
          take: 1,
        },
        session: {
          select: { state: true, finalizedAt: true, voidedAt: true },
        },
      },
      orderBy: { id: "asc" },
    });
    return rows.map((row) => {
      const evidence = row.evidenceRefs[0] ?? null;
      const terminalAt = row.session.state === "FINALIZED"
        ? row.session.finalizedAt
        : row.session.state === "VOID"
          ? row.session.voidedAt
          : null;
      return {
        uploadId: row.id,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        verifiedAt: row.verifiedAt,
        uploadStatus: row.status,
        uploadRetentionStatus: row.retentionStatus,
        evidenceRefId: evidence?.id ?? null,
        evidenceRetentionStatus: evidence?.retentionStatus ?? null,
        sessionState: row.session.state,
        terminalAt,
      };
    });
  }
}

type TransactionRunner = {
  $transaction<T>(callback: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
};

export type ListeningEvidenceServiceDependencies = {
  prisma: TransactionRunner;
  store: PrivateEvidenceStore;
  repository?: ListeningReviewRepository;
  lifecycleRepository?: ListeningEvidenceLifecycleRepository;
  authorizeAdmin?: typeof requireContentAdminInTransaction;
  requireFeature?: () => void;
  createUploadId?: () => string;
  now?: () => Date;
};

function fail(code: EvidenceServiceErrorCode): never {
  throw new ListeningEvidenceServiceError(code);
}

function rejected(code: EvidenceServiceErrorCode): { kind: "REJECTED"; code: EvidenceServiceErrorCode } {
  return { kind: "REJECTED", code };
}

function validDate(value: Date): boolean {
  return value instanceof Date && Number.isFinite(value.valueOf());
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

function exactKeys(record: Record<string, unknown>, expected: readonly string[]): boolean {
  const actual = Object.keys(record).sort((left, right) => left.localeCompare(right, "en"));
  const sortedExpected = [...expected].sort((left, right) => left.localeCompare(right, "en"));
  return actual.length === sortedExpected.length
    && actual.every((key, index) => key === sortedExpected[index]);
}

function parseUploadIntentResult(value: Prisma.JsonValue): UploadIntentResult {
  const record = ownPlainRecord(value);
  const clientPayload = record && ownPlainRecord(record.clientPayload);
  if (!record || !clientPayload
    || !exactKeys(record, ["uploadId", "pathname", "clientPayload", "expiresAt", "acceptedMimeType", "maxBytes"])
    || !exactKeys(clientPayload, ["uploadId"])
    || typeof record.uploadId !== "string"
    || typeof record.pathname !== "string"
    || typeof record.expiresAt !== "string"
    || typeof record.acceptedMimeType !== "string"
    || !Number.isSafeInteger(record.maxBytes)
    || clientPayload.uploadId !== record.uploadId) {
    return fail("EVIDENCE_UPLOAD_INVALID");
  }
  const mime = record.acceptedMimeType as AllowedEvidenceMime;
  if (!Object.prototype.hasOwnProperty.call(MIME_POLICY, mime)) return fail("EVIDENCE_UPLOAD_INVALID");
  try {
    assertEvidencePathnameMatchesMime(record.pathname, mime);
  } catch {
    return fail("EVIDENCE_UPLOAD_INVALID");
  }
  const expiresAt = new Date(record.expiresAt);
  if (!validDate(expiresAt)) return fail("EVIDENCE_UPLOAD_INVALID");
  return {
    uploadId: record.uploadId,
    pathname: record.pathname,
    clientPayload: { uploadId: record.uploadId },
    expiresAt: expiresAt.toISOString(),
    acceptedMimeType: mime,
    maxBytes: record.maxBytes as number,
  };
}

const MIME_POLICY: Readonly<Record<AllowedEvidenceMime, { kind: EvidenceKind; extension: string }>> = {
  "image/png": { kind: "SCREENSHOT", extension: "png" },
  "image/jpeg": { kind: "SCREENSHOT", extension: "jpg" },
  "image/webp": { kind: "SCREENSHOT", extension: "webp" },
  "text/plain": { kind: "TEXT_LOG", extension: "txt" },
  "application/json": { kind: "STRUCTURED_LOG", extension: "json" },
  "video/mp4": { kind: "SCREEN_RECORDING", extension: "mp4" },
  "video/webm": { kind: "SCREEN_RECORDING", extension: "webm" },
};

function evidencePathname(input: {
  sessionId: string;
  uploadId: string;
  evidenceKind: EvidenceKind;
  mimeType: AllowedEvidenceMime;
}): string {
  const policy = MIME_POLICY[input.mimeType];
  if (!policy || policy.kind !== input.evidenceKind) fail("EVIDENCE_UPLOAD_INVALID");
  const defaultPathname = createEvidencePathname({
    sessionId: input.sessionId,
    uploadId: input.uploadId,
    kind: input.evidenceKind,
  });
  const pathname = `${defaultPathname.slice(0, defaultPathname.lastIndexOf(".") + 1)}${policy.extension}`;
  assertEvidencePathnameMatchesMime(pathname, input.mimeType);
  return pathname;
}

function snapshotHasQuestion(session: LockedListeningReviewSession, questionId: string): boolean {
  const snapshotRecord = ownPlainRecord(session.snapshotJson);
  if (!snapshotRecord || !Array.isArray(snapshotRecord.questions)) return false;
  return snapshotRecord.questions.some((value) => {
    const question = ownPlainRecord(value);
    return question !== null && question.questionId === questionId;
  });
}

function uploadTarget(upload: StoredEvidenceUpload): {
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
} | null {
  if (typeof upload.targetQuestionId === "string" && upload.targetQuestionId.length > 0 && upload.targetCellKey === null) {
    return { targetKind: "QUESTION", targetKey: upload.targetQuestionId };
  }
  if (upload.targetQuestionId === null && typeof upload.targetCellKey === "string" && upload.targetCellKey.length > 0) {
    return { targetKind: "DELIVERY", targetKey: upload.targetCellKey };
  }
  return null;
}

function requireAssignedTarget(input: {
  actorUserId: string;
  sessionId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  session: LockedListeningReviewSession;
}): void {
  if (input.session.id !== input.sessionId || input.session.state !== "IN_REVIEW") fail("EVIDENCE_UPLOAD_DENIED");
  const role = input.targetKind === "QUESTION" ? "CONTENT_REVIEWER" : "DELIVERY_REVIEWER";
  const assigned = input.session.assignments.some((assignment) => (
    assignment.role === role && assignment.reviewerUserId === input.actorUserId
  ));
  if (!assigned) fail("EVIDENCE_UPLOAD_DENIED");
  if (input.targetKind === "QUESTION") {
    if (!snapshotHasQuestion(input.session, input.targetKey)) fail("EVIDENCE_UPLOAD_INVALID");
  } else if (!REPRESENTATIVE_DELIVERY_CELLS.some((cell) => cell.cellKey === input.targetKey)) {
    fail("EVIDENCE_UPLOAD_INVALID");
  }
}

function resultFromUpload(upload: StoredEvidenceUpload): UploadIntentResult {
  const mimeType = upload.expectedMimeType as AllowedEvidenceMime;
  const mimePolicy = Object.prototype.hasOwnProperty.call(MIME_POLICY, mimeType)
    ? MIME_POLICY[mimeType]
    : null;
  if (!validDate(upload.expiresAt)
    || !mimePolicy
    || mimePolicy.kind !== upload.expectedKind
    || !Number.isSafeInteger(upload.maxBytes)
    || upload.maxBytes !== EVIDENCE_LIMIT_BYTES[upload.expectedKind]) {
    return fail("EVIDENCE_UPLOAD_INVALID");
  }
  assertEvidencePathnameMatchesMime(upload.objectPathname, upload.expectedMimeType);
  return {
    uploadId: upload.id,
    pathname: upload.objectPathname,
    clientPayload: { uploadId: upload.id },
    expiresAt: upload.expiresAt.toISOString(),
    acceptedMimeType: mimeType,
    maxBytes: upload.maxBytes,
  };
}

function requestDigest(input: ParsedUploadIntentCommand): string {
  return createHash("sha256").update(stableCanonicalJson({
    sessionId: input.sessionId,
    targetKind: input.targetKind,
    targetKey: input.targetKey,
    evidenceKind: input.evidenceKind,
    declaredMimeType: input.declaredMimeType,
  }), "utf8").digest("hex");
}

function verifiedReplayMatches(upload: StoredEvidenceUpload): boolean {
  return upload.status === "VERIFIED"
    && upload.retentionStatus === "ACTIVE"
    && upload.readyDeclaredMimeType === upload.expectedMimeType
    && upload.readyDeclaredByteLength === upload.verifiedByteLength
    && Number.isSafeInteger(upload.readyDeclaredByteLength)
    && (upload.readyDeclaredByteLength as number) > 0
    && validDate(upload.readyAt as Date)
    && upload.verifiedKind === upload.expectedKind
    && upload.verifiedMimeType === upload.expectedMimeType
    && Number.isSafeInteger(upload.verifiedByteLength)
    && (upload.verifiedByteLength as number) > 0
    && (upload.verifiedByteLength as number) <= upload.maxBytes
    && typeof upload.verifiedSha256 === "string"
    && /^[a-f0-9]{64}$/.test(upload.verifiedSha256)
    && validDate(upload.verifiedAt as Date);
}

function laterDate(left: Date, right: Date): Date {
  return left.valueOf() >= right.valueOf() ? left : right;
}

function addCalendarMonthsUtc(value: Date, months: number): Date {
  const targetMonth = value.getUTCMonth() + months;
  const targetYear = value.getUTCFullYear() + Math.floor(targetMonth / 12);
  const normalizedMonth = ((targetMonth % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    targetYear,
    normalizedMonth,
    Math.min(value.getUTCDate(), lastDay),
    value.getUTCHours(),
    value.getUTCMinutes(),
    value.getUTCSeconds(),
    value.getUTCMilliseconds(),
  ));
}

export class ListeningEvidenceService {
  private readonly repository: ListeningReviewRepository;
  private readonly lifecycleRepository: ListeningEvidenceLifecycleRepository;
  private readonly authorizeAdmin: typeof requireContentAdminInTransaction;
  private readonly requireFeature: () => void;
  private readonly createUploadId: () => string;
  private readonly now: () => Date;

  constructor(private readonly dependencies: ListeningEvidenceServiceDependencies) {
    this.repository = dependencies.repository ?? new PrismaListeningReviewRepository();
    this.lifecycleRepository = dependencies.lifecycleRepository ?? new PrismaListeningEvidenceLifecycleRepository();
    this.authorizeAdmin = dependencies.authorizeAdmin ?? requireContentAdminInTransaction;
    this.requireFeature = dependencies.requireFeature ?? (() => requireListeningReviewFeature());
    this.createUploadId = dependencies.createUploadId ?? randomUUID;
    this.now = dependencies.now ?? (() => new Date());
  }

  private ensureFeature(): void {
    try {
      this.requireFeature();
    } catch {
      fail("EVIDENCE_UPLOAD_DENIED");
    }
  }

  private async transaction<T>(callback: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.dependencies.prisma.$transaction(callback);
    } catch (error) {
      if (error instanceof ListeningEvidenceServiceError) throw error;
      if (error instanceof ContentAdminTransactionAuthorizationError) fail("EVIDENCE_UPLOAD_DENIED");
      fail("EVIDENCE_STORE_UNAVAILABLE");
    }
  }

  async createUploadIntent(
    input: ParsedUploadIntentCommand & { actorUserId: string },
  ): Promise<UploadIntentResult> {
    this.ensureFeature();
    return this.transaction(async (tx) => {
      await this.authorizeAdmin(tx, input.actorUserId);
      const session = await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId });
      if (!session) fail("EVIDENCE_UPLOAD_DENIED");
      requireAssignedTarget({ ...input, session });

      const digest = requestDigest(input);
      const stored = await this.repository.findIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
      });
      if (stored) {
        if (stored.action !== UPLOAD_ACTION || stored.sessionId !== input.sessionId || stored.requestDigest !== digest) {
          fail("EVIDENCE_UPLOAD_INVALID");
        }
        const replay = parseUploadIntentResult(stored.resultJson);
        if (new Date(replay.expiresAt).valueOf() <= this.now().valueOf()) fail("EVIDENCE_UPLOAD_EXPIRED");
        return replay;
      }

      const createdAt = this.now();
      if (!validDate(createdAt)) fail("EVIDENCE_UPLOAD_INVALID");
      const uploadId = this.createUploadId();
      const pathname = evidencePathname({
        sessionId: input.sessionId,
        uploadId,
        evidenceKind: input.evidenceKind,
        mimeType: input.declaredMimeType,
      });
      const expiresAt = new Date(createdAt.valueOf() + UPLOAD_LIFETIME_MS);
      const maxBytes = EVIDENCE_LIMIT_BYTES[input.evidenceKind];
      const result: UploadIntentResult = {
        uploadId,
        pathname,
        clientPayload: { uploadId },
        expiresAt: expiresAt.toISOString(),
        acceptedMimeType: input.declaredMimeType,
        maxBytes,
      };
      await this.repository.reserveIdempotency(tx, {
        actorUserId: input.actorUserId,
        action: UPLOAD_ACTION,
        sessionId: input.sessionId,
        idempotencyKey: input.idempotencyKey,
        requestDigest: digest,
      });
      await this.lifecycleRepository.createUpload(tx, {
        id: uploadId,
        sessionId: input.sessionId,
        targetQuestionId: input.targetKind === "QUESTION" ? input.targetKey : null,
        targetCellKey: input.targetKind === "DELIVERY" ? input.targetKey : null,
        objectPathname: pathname,
        expectedKind: input.evidenceKind,
        expectedMimeType: input.declaredMimeType,
        maxBytes,
        uploaderUserId: input.actorUserId,
        expiresAt,
        status: "PENDING",
        readyDeclaredMimeType: null,
        readyDeclaredByteLength: null,
        readyAt: null,
        verifiedKind: null,
        verifiedMimeType: null,
        verifiedByteLength: null,
        verifiedSha256: null,
        verifiedAt: null,
        retentionStatus: "ACTIVE",
        createdAt,
      });
      await this.repository.completeIdempotency(tx, {
        actorUserId: input.actorUserId,
        idempotencyKey: input.idempotencyKey,
        resultJson: result as unknown as Prisma.JsonValue,
      });
      return result;
    });
  }

  async authorizeClientUpload(input: {
    actorUserId: string;
    uploadId: string;
  }): Promise<UploadIntentResult> {
    this.ensureFeature();
    return this.transaction(async (tx) => {
      await this.authorizeAdmin(tx, input.actorUserId);
      const parent = await this.lifecycleRepository.findUploadParent(tx, { uploadId: input.uploadId });
      if (!parent || typeof parent.sessionId !== "string" || parent.sessionId.length < 1) {
        fail("EVIDENCE_UPLOAD_DENIED");
      }
      const session = await this.repository.lockSessionAggregate(tx, { sessionId: parent.sessionId });
      if (!session) fail("EVIDENCE_UPLOAD_DENIED");
      const upload = await this.lifecycleRepository.lockUpload(tx, { uploadId: input.uploadId });
      if (!upload
        || upload.sessionId !== parent.sessionId
        || upload.uploaderUserId !== input.actorUserId) fail("EVIDENCE_UPLOAD_DENIED");
      const target = uploadTarget(upload);
      if (!target) fail("EVIDENCE_UPLOAD_INVALID");
      requireAssignedTarget({
        actorUserId: input.actorUserId,
        sessionId: parent.sessionId,
        ...target,
        session,
      });
      if (upload.status !== "PENDING" || upload.retentionStatus !== "ACTIVE") fail("EVIDENCE_UPLOAD_INVALID");
      if (upload.expiresAt.valueOf() <= this.now().valueOf()) {
        await this.lifecycleRepository.updateUploadFromStatus(tx, {
          uploadId: upload.id,
          expectedStatus: "PENDING",
          changes: { status: "ORPHANED" },
        });
        fail("EVIDENCE_UPLOAD_EXPIRED");
      }
      return resultFromUpload(upload);
    });
  }

  private async lockAuthorizedUploadForVerification(
    tx: Prisma.TransactionClient,
    input: { actorUserId: string; sessionId: string; uploadId: string },
  ): Promise<StoredEvidenceUpload | null> {
    await this.authorizeAdmin(tx, input.actorUserId);
    const session = await this.repository.lockSessionAggregate(tx, { sessionId: input.sessionId });
    if (!session) fail("EVIDENCE_UPLOAD_DENIED");
    const upload = await this.lifecycleRepository.lockUpload(tx, { uploadId: input.uploadId });
    if (!upload) return null;
    if (upload.sessionId !== input.sessionId || upload.uploaderUserId !== input.actorUserId) {
      fail("EVIDENCE_UPLOAD_DENIED");
    }
    const target = uploadTarget(upload);
    if (!target) fail("EVIDENCE_UPLOAD_INVALID");
    requireAssignedTarget({
      actorUserId: input.actorUserId,
      sessionId: input.sessionId,
      ...target,
      session,
    });
    return upload;
  }

  private async settleAuthorizedReadyUpload(
    input: { actorUserId: string; sessionId: string; uploadId: string },
    baseline: StoredEvidenceUpload,
    settlement: {
      changes: UploadStatusChanges;
      rejectedCode: EvidenceServiceErrorCode;
    },
  ): Promise<UploadVerificationResult> {
    try {
      return await this.transaction(async (tx) => {
        const current = await this.lockAuthorizedUploadForVerification(tx, input);
        if (!current) return rejected("EVIDENCE_NOT_FOUND");
        if (verifiedReplayMatches(current)) return { kind: "VERIFIED", uploadId: current.id };
        const unchanged = current.status === "READY_FOR_VERIFICATION"
          && current.retentionStatus === "ACTIVE"
          && current.sessionId === baseline.sessionId
          && current.targetQuestionId === baseline.targetQuestionId
          && current.targetCellKey === baseline.targetCellKey
          && current.objectPathname === baseline.objectPathname
          && current.expectedKind === baseline.expectedKind
          && current.expectedMimeType === baseline.expectedMimeType
          && current.maxBytes === baseline.maxBytes
          && current.uploaderUserId === baseline.uploaderUserId
          && current.readyDeclaredMimeType === baseline.readyDeclaredMimeType
          && current.readyDeclaredByteLength === baseline.readyDeclaredByteLength
          && current.readyAt?.valueOf() === baseline.readyAt?.valueOf();
        if (!unchanged) return rejected("EVIDENCE_UPLOAD_INVALID");
        const updated = await this.lifecycleRepository.updateUploadFromStatus(tx, {
          uploadId: current.id,
          expectedStatus: "READY_FOR_VERIFICATION",
          changes: settlement.changes,
        });
        if (!updated) return rejected("EVIDENCE_UPLOAD_INVALID");
        return settlement.changes.status === "VERIFIED"
          ? { kind: "VERIFIED", uploadId: current.id }
          : rejected(settlement.rejectedCode);
      });
    } catch (error) {
      return rejected(error instanceof ListeningEvidenceServiceError ? error.code : "EVIDENCE_STORE_UNAVAILABLE");
    }
  }

  async verifyCompletedUpload(input: {
    uploadId: string;
    pathname: string;
    declaredMimeType: string;
    declaredByteLength: number;
  }): Promise<UploadCallbackResult> {
    try {
      this.ensureFeature();
    } catch (error) {
      return rejected(error instanceof ListeningEvidenceServiceError ? error.code : "EVIDENCE_UPLOAD_DENIED");
    }
    const callback = ownPlainRecord(input);
    if (!callback
      || !exactKeys(callback, ["uploadId", "pathname", "declaredMimeType", "declaredByteLength"])
      || typeof callback.uploadId !== "string" || callback.uploadId.length < 1
      || typeof callback.pathname !== "string"
      || typeof callback.declaredMimeType !== "string"
      || !Number.isSafeInteger(callback.declaredByteLength)
      || (callback.declaredByteLength as number) < 1) {
      return rejected("EVIDENCE_UPLOAD_INVALID");
    }

    const now = this.now();
    if (!validDate(now)) return rejected("EVIDENCE_UPLOAD_INVALID");
    try {
      const result = await this.transaction((tx) => this.lifecycleRepository.transitionCompletedCallback(tx, {
        uploadId: callback.uploadId as string,
        pathname: callback.pathname as string,
        declaredMimeType: callback.declaredMimeType as string,
        declaredByteLength: callback.declaredByteLength as number,
        now,
      }));
      if (result === "READY" || result === "REPLAY") {
        return { kind: "READY_FOR_VERIFICATION", uploadId: callback.uploadId as string };
      }
      return rejected(result === "EXPIRED" ? "EVIDENCE_UPLOAD_EXPIRED" : "EVIDENCE_UPLOAD_INVALID");
    } catch (error) {
      return rejected(error instanceof ListeningEvidenceServiceError ? error.code : "EVIDENCE_STORE_UNAVAILABLE");
    }
  }

  async verifyAuthorizedUpload(input: {
    actorUserId: string;
    sessionId: string;
    uploadId: string;
  }): Promise<UploadVerificationResult> {
    try {
      this.ensureFeature();
    } catch (error) {
      return rejected(error instanceof ListeningEvidenceServiceError ? error.code : "EVIDENCE_UPLOAD_DENIED");
    }
    if (typeof input.actorUserId !== "string" || input.actorUserId.length < 1
      || typeof input.sessionId !== "string" || input.sessionId.length < 1
      || typeof input.uploadId !== "string" || input.uploadId.length < 1) {
      return rejected("EVIDENCE_UPLOAD_INVALID");
    }

    let upload: StoredEvidenceUpload | null;
    try {
      upload = await this.transaction((tx) => this.lockAuthorizedUploadForVerification(tx, input));
    } catch (error) {
      return rejected(error instanceof ListeningEvidenceServiceError ? error.code : "EVIDENCE_STORE_UNAVAILABLE");
    }
    if (!upload) return rejected("EVIDENCE_NOT_FOUND");
    if (verifiedReplayMatches(upload)) return { kind: "VERIFIED", uploadId: upload.id };
    const readyMetadataValid = upload.status === "READY_FOR_VERIFICATION"
      && upload.retentionStatus === "ACTIVE"
      && upload.readyDeclaredMimeType === upload.expectedMimeType
      && Number.isSafeInteger(upload.readyDeclaredByteLength)
      && (upload.readyDeclaredByteLength as number) > 0
      && (upload.readyDeclaredByteLength as number) <= upload.maxBytes
      && validDate(upload.readyAt as Date)
      && (upload.readyAt as Date).valueOf() <= upload.expiresAt.valueOf()
      && upload.maxBytes === EVIDENCE_LIMIT_BYTES[upload.expectedKind];
    if (!readyMetadataValid) return rejected("EVIDENCE_UPLOAD_INVALID");
    try {
      assertEvidencePathnameMatchesMime(upload.objectPathname, upload.expectedMimeType);
    } catch {
      return this.settleAuthorizedReadyUpload(input, upload, {
        changes: { status: "REJECTED" },
        rejectedCode: "EVIDENCE_UPLOAD_INVALID",
      });
    }

    let stored;
    try {
      stored = await this.dependencies.store.read({ pathname: upload.objectPathname, useCache: false });
    } catch {
      return rejected("EVIDENCE_STORE_UNAVAILABLE");
    }
    if (!stored) {
      return this.settleAuthorizedReadyUpload(input, upload, {
        changes: { status: "REJECTED" },
        rejectedCode: "EVIDENCE_NOT_FOUND",
      });
    }
    if (stored.contentType !== upload.expectedMimeType
      || stored.size !== upload.readyDeclaredByteLength
      || stored.size > upload.maxBytes) {
      return this.settleAuthorizedReadyUpload(input, upload, {
        changes: { status: "REJECTED" },
        rejectedCode: "EVIDENCE_UPLOAD_INVALID",
      });
    }

    let metadata;
    try {
      metadata = await verifyEvidenceStream({
        kind: upload.expectedKind,
        declaredMime: stored.contentType,
        stream: stored.stream,
      });
    } catch (error) {
      if (!(error instanceof EvidencePolicyError)) return rejected("EVIDENCE_STORE_UNAVAILABLE");
      return this.settleAuthorizedReadyUpload(input, upload, {
        changes: { status: "REJECTED" },
        rejectedCode: "EVIDENCE_UPLOAD_INVALID",
      });
    }
    if (metadata.byteLength !== upload.readyDeclaredByteLength
      || metadata.mimeType !== upload.expectedMimeType
      || metadata.kind !== upload.expectedKind) {
      return this.settleAuthorizedReadyUpload(input, upload, {
        changes: { status: "REJECTED" },
        rejectedCode: "EVIDENCE_UPLOAD_INVALID",
      });
    }

    const verifiedAt = this.now();
    if (!validDate(verifiedAt)) return rejected("EVIDENCE_UPLOAD_INVALID");
    return this.settleAuthorizedReadyUpload(input, upload, {
      changes: {
        status: "VERIFIED",
        verifiedKind: metadata.kind,
        verifiedMimeType: metadata.mimeType,
        verifiedByteLength: metadata.byteLength,
        verifiedSha256: metadata.sha256,
        verifiedAt,
      },
      rejectedCode: "EVIDENCE_UPLOAD_INVALID",
    });
  }

  async openAuthorizedEvidence(input: {
    actorUserId: string;
    evidenceId: string;
  }): Promise<{
    stream: ReadableStream<Uint8Array>;
    mimeType: AllowedEvidenceMime;
    byteLength: number;
  } | null> {
    this.ensureFeature();
    const evidence = await this.transaction(async (tx) => {
      await this.authorizeAdmin(tx, input.actorUserId);
      const stored = await this.lifecycleRepository.findEvidenceForRead(tx, { evidenceId: input.evidenceId });
      if (!stored) return null;
      const session = await this.repository.lockSessionAggregate(tx, { sessionId: stored.sessionId });
      const expectedRole = stored.revisionTargetKind === "QUESTION"
        ? "CONTENT_REVIEWER"
        : "DELIVERY_REVIEWER";
      const exactTarget = stored.uploadTargetKind === stored.revisionTargetKind
        && stored.uploadTargetKey === stored.revisionTargetKey;
      const exactReviewer = stored.revisionReviewerUserId === input.actorUserId
        && stored.revisionRole === expectedRole;
      const currentlyAssigned = session?.assignments.some((assignment) => (
        assignment.role === expectedRole && assignment.reviewerUserId === input.actorUserId
      )) ?? false;
      if (!session || !exactTarget || !exactReviewer || !currentlyAssigned) return null;
      if (stored.retentionStatus !== "ACTIVE"
        || stored.uploadRetentionStatus !== "ACTIVE"
        || stored.uploadStatus !== "VERIFIED"
        || !Number.isSafeInteger(stored.byteLength)
        || stored.byteLength < 1
        || !/^[a-f0-9]{64}$/.test(stored.sha256)) return null;
      try {
        assertEvidencePathnameMatchesMime(stored.objectPathname, stored.mimeType);
      } catch {
        return null;
      }
      return stored;
    });
    if (!evidence) return null;

    let stored;
    try {
      stored = await this.dependencies.store.read({ pathname: evidence.objectPathname, useCache: false });
    } catch {
      fail("EVIDENCE_STORE_UNAVAILABLE");
    }
    if (!stored) return null;
    if (stored.contentType !== evidence.mimeType || stored.size !== evidence.byteLength) {
      fail("EVIDENCE_STORE_UNAVAILABLE");
    }
    return {
      stream: stored.stream,
      mimeType: evidence.mimeType as AllowedEvidenceMime,
      byteLength: evidence.byteLength,
    };
  }

  async listRetentionCandidates(input: { now: Date }): Promise<readonly RetentionCandidate[]> {
    this.ensureFeature();
    if (!validDate(input.now)) fail("EVIDENCE_UPLOAD_INVALID");
    const rows = await this.transaction((tx) => this.lifecycleRepository.listRetentionRows(tx));
    const candidates: RetentionCandidate[] = [];
    for (const row of rows) {
      if (!validDate(row.createdAt) || !validDate(row.expiresAt) || row.uploadRetentionStatus !== "ACTIVE") continue;
      if (row.evidenceRefId === null) {
        const ageEligibleAt = new Date(row.createdAt.valueOf() + ORPHAN_MINIMUM_AGE_MS);
        const eligibleAt = laterDate(ageEligibleAt, row.expiresAt);
        if (eligibleAt.valueOf() <= input.now.valueOf()) {
          candidates.push({
            uploadId: row.uploadId,
            action: "ORPHAN_CLEANUP",
            eligibleAt: eligibleAt.toISOString(),
          });
        }
        continue;
      }
      if (row.evidenceRetentionStatus !== "ACTIVE"
        || row.uploadStatus !== "VERIFIED"
        || !row.verifiedAt
        || !validDate(row.verifiedAt)
        || !row.terminalAt
        || !validDate(row.terminalAt)
        || (row.sessionState !== "FINALIZED" && row.sessionState !== "VOID")) continue;
      const eligibleAt = addCalendarMonthsUtc(laterDate(row.verifiedAt, row.terminalAt), 12);
      if (eligibleAt.valueOf() <= input.now.valueOf()) {
        candidates.push({
          uploadId: row.uploadId,
          action: "BINARY_PURGE",
          eligibleAt: eligibleAt.toISOString(),
        });
      }
    }
    return candidates.sort((left, right) => (
      left.eligibleAt.localeCompare(right.eligibleAt, "en")
      || left.uploadId.localeCompare(right.uploadId, "en")
      || left.action.localeCompare(right.action, "en")
    ));
  }
}
