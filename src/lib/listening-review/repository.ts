import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import type {
  CanonicalListeningSnapshot,
  DeliveryEnvironment,
  EvidenceKind,
  RetentionStatus,
  ReviewResult,
  ReviewRole,
  ReviewSessionState,
} from "@/lib/listening-review/types";

export type StoredIdempotencyResult = {
  status: "COMPLETED";
  action: string;
  sessionId: string | null;
  requestDigest: string;
  resultJson: Prisma.JsonValue;
};

const MAX_IDEMPOTENCY_ACTION_LENGTH = 80;
const MAX_IDEMPOTENCY_SESSION_ID_LENGTH = 128;

export class ListeningReviewRepositoryDataError extends Error {
  constructor() {
    super("Invalid stored Listening review idempotency identity.");
    this.name = "ListeningReviewRepositoryDataError";
  }
}

export type ListeningReviewSessionSummary = {
  id: string;
  state: ReviewSessionState;
  version: number;
  creatorUserId: string;
  updatedAt: string;
  assignments: readonly { role: ReviewRole }[];
};

export type BoundedListeningReviewRows<T> = {
  items: readonly T[];
  truncated: boolean;
};

export const LISTENING_REVIEW_SESSION_LIST_LIMIT = 50;
export const LISTENING_REVIEW_DETAIL_REVISION_LIMIT = 200;
export const LISTENING_REVIEW_CONTENT_TARGET_LIMIT = 8;
export const LISTENING_REVIEW_DELIVERY_TARGET_LIMIT = REPRESENTATIVE_DELIVERY_CELLS.length;
export const LISTENING_REVIEW_MAX_RETURNED_REVISION_LIMIT = LISTENING_REVIEW_DETAIL_REVISION_LIMIT
  + Math.max(LISTENING_REVIEW_CONTENT_TARGET_LIMIT, LISTENING_REVIEW_DELIVERY_TARGET_LIMIT);
export const LISTENING_REVIEW_EVIDENCE_PER_REVISION_LIMIT = 8;
export const LISTENING_REVIEW_MAX_RETURNED_EVIDENCE_LIMIT = LISTENING_REVIEW_MAX_RETURNED_REVISION_LIMIT
  * LISTENING_REVIEW_EVIDENCE_PER_REVISION_LIMIT;

export type LockedListeningReviewAssignment = {
  id: string;
  role: ReviewRole;
  reviewerUserId: string;
  reviewerCode: string;
};

export type LockedListeningQuestionReview = {
  id: string;
  questionId: string;
  questionHash: string;
  revision: number;
  role: ReviewRole;
  reviewerUserId: string;
  reviewerCode: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  verifiedEvidenceCount: number;
  submittedAt: Date;
};

export type LockedListeningDeliveryCheck = {
  id: string;
  cellKey: string;
  assetId: string;
  questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  flow: string;
  browser: string;
  operatingSystem: string;
  deviceClass: string;
  environment: DeliveryEnvironment;
  assistiveTechnology: string;
  stale: boolean;
  revision: number;
  role: ReviewRole;
  reviewerUserId: string;
  reviewerCode: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  verifiedEvidenceCount: number;
  submittedAt: Date;
};

export type LockedListeningEvidenceRef = {
  id: string;
  uploadId: string;
  questionReviewId: string | null;
  deliveryCheckId: string | null;
};

export type LockedListeningReviewSession = {
  id: string;
  state: ReviewSessionState;
  version: number;
  packId: string;
  packHash: string;
  gitCommitSha: string;
  snapshotJson: Prisma.JsonValue;
  creatorUserId: string;
  finalizedAt: Date | null;
  assignments: LockedListeningReviewAssignment[];
  questionReviews: LockedListeningQuestionReview[];
  deliveryChecks: LockedListeningDeliveryCheck[];
  evidenceRefs: LockedListeningEvidenceRef[];
};

export type ListeningReviewUserIdentity = {
  id: string;
  email: string;
  role: "STUDENT" | "ADMIN";
  displayName: string;
};

export type VerifiedEvidenceUpload = {
  id: string;
  kind: EvidenceKind;
  objectPathname: string;
  mimeType: string;
  byteLength: number;
  sha256: string;
  uploaderUserId: string;
};

/** Narrow records used only by the server-side admin review projection. */
export type ListeningReviewViewSession = {
  id: string;
  state: ReviewSessionState;
  version: number;
  creatorUserId: string;
  snapshotJson: Prisma.JsonValue;
  assignments: readonly Pick<LockedListeningReviewAssignment, "role" | "reviewerUserId">[];
};

export type ListeningReviewViewRevision = {
  id: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  submittedAt: Date;
  stale: boolean;
};

export type ListeningReviewViewEvidence = {
  id: string;
  uploadId: string;
  questionReviewId: string | null;
  deliveryCheckId: string | null;
  kind: EvidenceKind;
  mimeType: string;
  byteLength: number;
  sha256: string;
  uploadedAt: Date;
  retentionStatus: RetentionStatus;
};

export interface ListeningReviewViewRepository {
  readSessionForView(input: { sessionId: string }): Promise<ListeningReviewViewSession | null>;
  listRevisionsForView(input: {
    sessionId: string;
    targetKind: "QUESTION" | "DELIVERY";
  }): Promise<BoundedListeningReviewRows<ListeningReviewViewRevision>>;
  listLatestRevisionsByTargetForView(input: {
    sessionId: string;
    targetKind: "QUESTION" | "DELIVERY";
    targetKeys: readonly string[];
  }): Promise<readonly ListeningReviewViewRevision[]>;
  listEvidenceForView(input: {
    sessionId: string;
    targetKind: "QUESTION" | "DELIVERY";
    revisionIds: readonly string[];
  }): Promise<BoundedListeningReviewRows<ListeningReviewViewEvidence>>;
}

type CreateQuestionReviewInput = {
  sessionId: string;
  questionId: string;
  questionHash: string;
  revision: number;
  role: "CONTENT_REVIEWER";
  reviewerUserId: string;
  reviewerCode: string;
  reviewerDisplayName: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  verifiedEvidenceCount: number;
  submittedAt: Date;
};

type CreateDeliveryCheckInput = {
  sessionId: string;
  cellKey: string;
  assetId: string;
  questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  flow: string;
  browser: string;
  operatingSystem: string;
  deviceClass: string;
  environment: DeliveryEnvironment;
  assistiveTechnology: string;
  stale: boolean;
  revision: number;
  role: "DELIVERY_REVIEWER";
  reviewerUserId: string;
  reviewerCode: string;
  reviewerDisplayName: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  verifiedEvidenceCount: number;
  submittedAt: Date;
};

export interface ListeningReviewRepository {
  listSessions(tx: Prisma.TransactionClient): Promise<BoundedListeningReviewRows<ListeningReviewSessionSummary>>;
  findIdempotency(
    tx: Prisma.TransactionClient,
    input: { actorUserId: string; idempotencyKey: string },
  ): Promise<StoredIdempotencyResult | null>;
  reserveIdempotency(
    tx: Prisma.TransactionClient,
    input: {
      actorUserId: string;
      action: string;
      sessionId: string | null;
      idempotencyKey: string;
      requestDigest: string;
    },
  ): Promise<void>;
  completeIdempotency(
    tx: Prisma.TransactionClient,
    input: { actorUserId: string; idempotencyKey: string; resultJson: Prisma.JsonValue },
  ): Promise<void>;
  createSessionRecord(
    tx: Prisma.TransactionClient,
    input: { creatorUserId: string; snapshot: CanonicalListeningSnapshot },
  ): Promise<{ sessionId: string }>;
  lockSessionAggregate(
    tx: Prisma.TransactionClient,
    input: { sessionId: string },
  ): Promise<LockedListeningReviewSession | null>;
  getUserIdentity(
    tx: Prisma.TransactionClient,
    input: { userId: string },
  ): Promise<ListeningReviewUserIdentity | null>;
  upsertAssignment(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      role: ReviewRole;
      reviewerUserId: string;
      reviewerCode: string;
      assignedByUserId: string;
    },
  ): Promise<void>;
  transitionSessionState(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      state: ReviewSessionState;
      actorUserId: string;
      at: Date;
    },
  ): Promise<void>;
  createQuestionReview(
    tx: Prisma.TransactionClient,
    input: CreateQuestionReviewInput,
  ): Promise<{ reviewId: string }>;
  createDeliveryCheck(
    tx: Prisma.TransactionClient,
    input: CreateDeliveryCheckInput,
  ): Promise<{ deliveryCheckId: string }>;
  lockVerifiedUploadsForSubmission(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      actorUserId: string;
      targetKind: "QUESTION" | "DELIVERY";
      targetKey: string;
      uploadIds: readonly string[];
    },
  ): Promise<VerifiedEvidenceUpload[]>;
  createEvidenceRefs(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      questionReviewId: string | null;
      deliveryCheckId: string | null;
      uploads: readonly VerifiedEvidenceUpload[];
    },
  ): Promise<void>;
  incrementSessionVersion(
    tx: Prisma.TransactionClient,
    input: { sessionId: string },
  ): Promise<void>;
}

type SessionLockRow = Omit<LockedListeningReviewSession, "assignments" | "questionReviews" | "deliveryChecks" | "evidenceRefs">;
type VerifiedUploadRow = {
  id: string;
  verifiedKind: EvidenceKind;
  objectPathname: string;
  verifiedMimeType: string;
  verifiedByteLength: number;
  verifiedSha256: string;
  uploaderUserId: string;
};

export class PrismaListeningReviewRepository implements ListeningReviewRepository {
  async listSessions(tx: Prisma.TransactionClient): Promise<BoundedListeningReviewRows<ListeningReviewSessionSummary>> {
    const rows = await tx.listeningReviewSession.findMany({
      select: {
        id: true,
        state: true,
        version: true,
        creatorUserId: true,
        updatedAt: true,
        assignments: {
          select: { role: true },
          orderBy: [{ role: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      take: LISTENING_REVIEW_SESSION_LIST_LIMIT + 1,
    });
    return {
      items: rows.slice(0, LISTENING_REVIEW_SESSION_LIST_LIMIT).map((row) => ({
        ...row,
        updatedAt: row.updatedAt.toISOString(),
      })),
      truncated: rows.length > LISTENING_REVIEW_SESSION_LIST_LIMIT,
    };
  }

  async findIdempotency(
    tx: Prisma.TransactionClient,
    input: { actorUserId: string; idempotencyKey: string },
  ): Promise<StoredIdempotencyResult | null> {
    const stored = await tx.listeningReviewIdempotency.findUnique({
      where: { actorUserId_idempotencyKey: input },
      select: {
        status: true,
        action: true,
        sessionId: true,
        requestDigest: true,
        resultJson: true,
      },
    });
    if (!stored || stored.status !== "COMPLETED" || stored.resultJson === null) return null;
    if (typeof stored.action !== "string"
      || stored.action.trim().length === 0
      || stored.action.length > MAX_IDEMPOTENCY_ACTION_LENGTH
      || (stored.sessionId !== null && (
        typeof stored.sessionId !== "string"
        || stored.sessionId.trim().length === 0
        || stored.sessionId.length > MAX_IDEMPOTENCY_SESSION_ID_LENGTH
      ))) {
      throw new ListeningReviewRepositoryDataError();
    }
    return {
      status: "COMPLETED",
      action: stored.action,
      sessionId: stored.sessionId,
      requestDigest: stored.requestDigest,
      resultJson: stored.resultJson,
    };
  }

  async reserveIdempotency(
    tx: Prisma.TransactionClient,
    input: {
      actorUserId: string;
      action: string;
      sessionId: string | null;
      idempotencyKey: string;
      requestDigest: string;
    },
  ): Promise<void> {
    await tx.listeningReviewIdempotency.create({ data: input });
  }

  async completeIdempotency(
    tx: Prisma.TransactionClient,
    input: { actorUserId: string; idempotencyKey: string; resultJson: Prisma.JsonValue },
  ): Promise<void> {
    await tx.listeningReviewIdempotency.update({
      where: {
        actorUserId_idempotencyKey: {
          actorUserId: input.actorUserId,
          idempotencyKey: input.idempotencyKey,
        },
      },
      data: {
        status: "COMPLETED",
        resultJson: input.resultJson as Prisma.InputJsonValue,
        completedAt: new Date(),
      },
      select: { id: true },
    });
  }

  async createSessionRecord(
    tx: Prisma.TransactionClient,
    input: { creatorUserId: string; snapshot: CanonicalListeningSnapshot },
  ): Promise<{ sessionId: string }> {
    const row = await tx.listeningReviewSession.create({
      data: {
        packId: input.snapshot.packId,
        packHash: input.snapshot.packHash,
        gitCommitSha: input.snapshot.gitCommitSha,
        snapshotJson: input.snapshot as unknown as Prisma.InputJsonValue,
        creatorUserId: input.creatorUserId,
      },
      select: { id: true },
    });
    return { sessionId: row.id };
  }

  async lockSessionAggregate(
    tx: Prisma.TransactionClient,
    input: { sessionId: string },
  ): Promise<LockedListeningReviewSession | null> {
    const sessionRows = await tx.$queryRaw<SessionLockRow[]>`
      SELECT "id", "state", "version", "packId", "packHash", "gitCommitSha",
             "snapshotJson", "creatorUserId", "finalizedAt"
      FROM "ListeningReviewSession"
      WHERE "id" = ${input.sessionId}
      FOR UPDATE
    `;
    const session = sessionRows[0];
    if (!session) return null;

    const assignments = await tx.$queryRaw<LockedListeningReviewAssignment[]>`
      SELECT "id", "role", "reviewerUserId", "reviewerCode"
      FROM "ListeningReviewAssignment"
      WHERE "sessionId" = ${input.sessionId}
      ORDER BY "role" ASC, "id" ASC
      FOR UPDATE
    `;
    const questionReviews = await tx.$queryRaw<LockedListeningQuestionReview[]>`
      SELECT "id", "questionId", "questionHash", "revision", "role",
             "reviewerUserId", "reviewerCode", "result", "checklistJson", "note",
             "verifiedEvidenceCount", "submittedAt"
      FROM "ListeningQuestionReview"
      WHERE "sessionId" = ${input.sessionId}
      ORDER BY "questionId" ASC, "revision" ASC, "id" ASC
      FOR UPDATE
    `;
    const deliveryChecks = await tx.$queryRaw<LockedListeningDeliveryCheck[]>`
      SELECT "id", "cellKey", "assetId", "questionType", "flow", "browser",
             "operatingSystem", "deviceClass", "environment", "assistiveTechnology",
             "stale", "revision", "role", "reviewerUserId", "reviewerCode", "result",
             "checklistJson", "note", "verifiedEvidenceCount", "submittedAt"
      FROM "ListeningDeliveryCheck"
      WHERE "sessionId" = ${input.sessionId}
      ORDER BY "cellKey" ASC, "revision" ASC, "id" ASC
      FOR UPDATE
    `;
    const evidenceRefs = await tx.$queryRaw<LockedListeningEvidenceRef[]>`
      SELECT "id", "uploadId", "questionReviewId", "deliveryCheckId"
      FROM "ListeningEvidenceRef"
      WHERE "sessionId" = ${input.sessionId}
      ORDER BY "uploadId" ASC, "id" ASC
      FOR UPDATE
    `;

    return { ...session, assignments, questionReviews, deliveryChecks, evidenceRefs };
  }

  async getUserIdentity(
    tx: Prisma.TransactionClient,
    input: { userId: string },
  ): Promise<ListeningReviewUserIdentity | null> {
    return tx.user.findUnique({
      where: { id: input.userId },
      select: { id: true, email: true, role: true, displayName: true },
    });
  }

  async upsertAssignment(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      role: ReviewRole;
      reviewerUserId: string;
      reviewerCode: string;
      assignedByUserId: string;
    },
  ): Promise<void> {
    await tx.listeningReviewAssignment.upsert({
      where: { sessionId_role: { sessionId: input.sessionId, role: input.role } },
      create: input,
      update: {
        reviewerUserId: input.reviewerUserId,
        reviewerCode: input.reviewerCode,
        assignedByUserId: input.assignedByUserId,
      },
      select: { id: true },
    });
  }

  async transitionSessionState(
    tx: Prisma.TransactionClient,
    input: { sessionId: string; state: ReviewSessionState; actorUserId: string; at: Date },
  ): Promise<void> {
    const terminal = input.state === "FINALIZED"
      ? { finalizedAt: input.at, finalizedByUserId: input.actorUserId }
      : input.state === "VOID"
        ? { voidedAt: input.at, voidedByUserId: input.actorUserId }
        : {};
    await tx.listeningReviewSession.update({
      where: { id: input.sessionId },
      data: { state: input.state, version: { increment: 1 }, ...terminal },
      select: { id: true },
    });
  }

  async createQuestionReview(
    tx: Prisma.TransactionClient,
    input: CreateQuestionReviewInput,
  ): Promise<{ reviewId: string }> {
    const row = await tx.listeningQuestionReview.create({
      data: { ...input, checklistJson: input.checklistJson as Prisma.InputJsonValue },
      select: { id: true },
    });
    return { reviewId: row.id };
  }

  async createDeliveryCheck(
    tx: Prisma.TransactionClient,
    input: CreateDeliveryCheckInput,
  ): Promise<{ deliveryCheckId: string }> {
    const row = await tx.listeningDeliveryCheck.create({
      data: { ...input, checklistJson: input.checklistJson as Prisma.InputJsonValue },
      select: { id: true },
    });
    return { deliveryCheckId: row.id };
  }

  async lockVerifiedUploadsForSubmission(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      actorUserId: string;
      targetKind: "QUESTION" | "DELIVERY";
      targetKey: string;
      uploadIds: readonly string[];
    },
  ): Promise<VerifiedEvidenceUpload[]> {
    if (input.uploadIds.length === 0) return [];
    const uploadIds = [...input.uploadIds].sort((left, right) => left.localeCompare(right, "en"));
    const targetPredicate = input.targetKind === "QUESTION"
      ? Prisma.sql`upload."targetQuestionId" = ${input.targetKey} AND upload."targetCellKey" IS NULL`
      : Prisma.sql`upload."targetQuestionId" IS NULL AND upload."targetCellKey" = ${input.targetKey}`;
    const rows = await tx.$queryRaw<VerifiedUploadRow[]>`
      SELECT upload."id", upload."verifiedKind", upload."objectPathname",
             upload."verifiedMimeType", upload."verifiedByteLength", upload."verifiedSha256",
             upload."uploaderUserId"
      FROM "ListeningEvidenceUpload" AS upload
      LEFT JOIN "ListeningEvidenceRef" AS ref ON ref."uploadId" = upload."id"
      WHERE upload."id" IN (${Prisma.join(uploadIds)})
        AND upload."sessionId" = ${input.sessionId}
        AND upload."uploaderUserId" = ${input.actorUserId}
        AND ${targetPredicate}
        AND upload."status" = 'VERIFIED'
        AND upload."retentionStatus" = 'ACTIVE'
        AND upload."verifiedKind" IS NOT NULL
        AND upload."verifiedMimeType" IS NOT NULL
        AND upload."verifiedByteLength" IS NOT NULL
        AND upload."verifiedSha256" IS NOT NULL
        AND upload."verifiedAt" IS NOT NULL
        AND upload."expiresAt" > CURRENT_TIMESTAMP
        AND ref."id" IS NULL
      ORDER BY upload."id" ASC
      FOR UPDATE OF upload
    `;
    return rows.map((row) => ({
      id: row.id,
      kind: row.verifiedKind,
      objectPathname: row.objectPathname,
      mimeType: row.verifiedMimeType,
      byteLength: row.verifiedByteLength,
      sha256: row.verifiedSha256,
      uploaderUserId: row.uploaderUserId,
    }));
  }

  async createEvidenceRefs(
    tx: Prisma.TransactionClient,
    input: {
      sessionId: string;
      questionReviewId: string | null;
      deliveryCheckId: string | null;
      uploads: readonly VerifiedEvidenceUpload[];
    },
  ): Promise<void> {
    if (input.uploads.length === 0) return;
    await tx.listeningEvidenceRef.createMany({
      data: input.uploads.map((upload) => ({
        sessionId: input.sessionId,
        uploadId: upload.id,
        questionReviewId: input.questionReviewId,
        deliveryCheckId: input.deliveryCheckId,
        kind: upload.kind,
        objectPathname: upload.objectPathname,
        mimeType: upload.mimeType,
        byteLength: upload.byteLength,
        sha256: upload.sha256,
        uploaderUserId: upload.uploaderUserId,
      })),
    });
  }

  async incrementSessionVersion(
    tx: Prisma.TransactionClient,
    input: { sessionId: string },
  ): Promise<void> {
    await tx.listeningReviewSession.update({
      where: { id: input.sessionId },
      data: { version: { increment: 1 } },
      select: { id: true },
    });
  }
}

const QUESTION_REVISION_VIEW_SELECT = {
  id: true,
  questionId: true,
  questionHash: true,
  result: true,
  checklistJson: true,
  note: true,
  submittedAt: true,
} as const;

const DELIVERY_REVISION_VIEW_SELECT = {
  id: true,
  cellKey: true,
  result: true,
  checklistJson: true,
  note: true,
  stale: true,
  submittedAt: true,
} as const;

const EVIDENCE_VIEW_SELECT = {
  id: true,
  uploadId: true,
  questionReviewId: true,
  deliveryCheckId: true,
  kind: true,
  mimeType: true,
  byteLength: true,
  sha256: true,
  createdAt: true,
  retentionStatus: true,
} as const;

function questionRevisionForView(row: {
  id: string;
  questionId: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  submittedAt: Date;
}): ListeningReviewViewRevision {
  return {
    id: row.id,
    targetKind: "QUESTION",
    targetKey: row.questionId,
    result: row.result,
    checklistJson: row.checklistJson,
    note: row.note,
    submittedAt: row.submittedAt,
    stale: false,
  };
}

function deliveryRevisionForView(row: {
  id: string;
  cellKey: string;
  result: ReviewResult;
  checklistJson: Prisma.JsonValue;
  note: string | null;
  stale: boolean;
  submittedAt: Date;
}): ListeningReviewViewRevision {
  return {
    id: row.id,
    targetKind: "DELIVERY",
    targetKey: row.cellKey,
    result: row.result,
    checklistJson: row.checklistJson,
    note: row.note,
    submittedAt: row.submittedAt,
    stale: row.stale,
  };
}

function evidenceForView(row: {
  id: string;
  uploadId: string;
  questionReviewId: string | null;
  deliveryCheckId: string | null;
  kind: EvidenceKind;
  mimeType: string;
  byteLength: number;
  sha256: string;
  createdAt: Date;
  retentionStatus: RetentionStatus;
}): ListeningReviewViewEvidence {
  return {
    id: row.id,
    uploadId: row.uploadId,
    questionReviewId: row.questionReviewId,
    deliveryCheckId: row.deliveryCheckId,
    kind: row.kind,
    mimeType: row.mimeType,
    byteLength: row.byteLength,
    sha256: row.sha256,
    uploadedAt: row.createdAt,
    retentionStatus: row.retentionStatus,
  };
}

function boundedUniqueKeys(values: readonly string[], limit: number): readonly string[] {
  if (values.length > limit) throw new ListeningReviewRepositoryDataError();
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== "string" || value.length < 1 || value.length > 1_024 || seen.has(value)) {
      throw new ListeningReviewRepositoryDataError();
    }
    seen.add(value);
    keys.push(value);
  }
  return keys;
}

/**
 * Read-only adapter deliberately kept outside pages/actions. The first call
 * exposes only snapshot/assignment routing data; bounded history, latest-target,
 * and evidence reads stay separate so callers reject stale sources first.
 */
export function createListeningReviewViewRepository(): ListeningReviewViewRepository {
  const run = <T>(callback: (tx: Prisma.TransactionClient) => Promise<T>) => prisma.$transaction(callback);
  return {
    async readSessionForView(input) {
      return run(async (tx) => {
        const row = await tx.listeningReviewSession.findUnique({
          where: { id: input.sessionId },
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
        return row;
      });
    },
    async listRevisionsForView(input) {
      return run(async (tx) => {
        if (input.targetKind === "QUESTION") {
          const rows = await tx.listeningQuestionReview.findMany({
            where: { sessionId: input.sessionId },
            select: QUESTION_REVISION_VIEW_SELECT,
            orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
            take: LISTENING_REVIEW_DETAIL_REVISION_LIMIT + 1,
          });
          return {
            items: rows.slice(0, LISTENING_REVIEW_DETAIL_REVISION_LIMIT).map(questionRevisionForView).reverse(),
            truncated: rows.length > LISTENING_REVIEW_DETAIL_REVISION_LIMIT,
          };
        }
        const rows = await tx.listeningDeliveryCheck.findMany({
          where: { sessionId: input.sessionId },
          select: DELIVERY_REVISION_VIEW_SELECT,
          orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
          take: LISTENING_REVIEW_DETAIL_REVISION_LIMIT + 1,
        });
        return {
          items: rows.slice(0, LISTENING_REVIEW_DETAIL_REVISION_LIMIT).map(deliveryRevisionForView).reverse(),
          truncated: rows.length > LISTENING_REVIEW_DETAIL_REVISION_LIMIT,
        };
      });
    },
    async listLatestRevisionsByTargetForView(input) {
      const targetLimit = input.targetKind === "QUESTION"
        ? LISTENING_REVIEW_CONTENT_TARGET_LIMIT
        : LISTENING_REVIEW_DELIVERY_TARGET_LIMIT;
      const targetKeys = boundedUniqueKeys(input.targetKeys, targetLimit);
      if (targetKeys.length === 0) return [];
      return run(async (tx) => {
        const latest: ListeningReviewViewRevision[] = [];
        for (const targetKey of targetKeys) {
          if (input.targetKind === "QUESTION") {
            const row = await tx.listeningQuestionReview.findFirst({
              where: { sessionId: input.sessionId, questionId: targetKey },
              select: QUESTION_REVISION_VIEW_SELECT,
              orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
            });
            if (row) latest.push(questionRevisionForView(row));
          } else {
            const row = await tx.listeningDeliveryCheck.findFirst({
              where: { sessionId: input.sessionId, cellKey: targetKey },
              select: DELIVERY_REVISION_VIEW_SELECT,
              orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
            });
            if (row) latest.push(deliveryRevisionForView(row));
          }
        }
        return latest;
      });
    },
    async listEvidenceForView(input) {
      const revisionIds = boundedUniqueKeys(input.revisionIds, LISTENING_REVIEW_MAX_RETURNED_REVISION_LIMIT);
      if (revisionIds.length === 0) return { items: [], truncated: false };
      return run(async (tx) => {
        const rows = await tx.listeningEvidenceRef.findMany({
          where: input.targetKind === "QUESTION"
            ? { sessionId: input.sessionId, questionReviewId: { in: [...revisionIds] } }
            : { sessionId: input.sessionId, deliveryCheckId: { in: [...revisionIds] } },
          select: EVIDENCE_VIEW_SELECT,
          orderBy: input.targetKind === "QUESTION"
            ? [{ questionReviewId: "asc" as const }, { createdAt: "desc" as const }, { id: "desc" as const }]
            : [{ deliveryCheckId: "asc" as const }, { createdAt: "desc" as const }, { id: "desc" as const }],
          take: LISTENING_REVIEW_MAX_RETURNED_EVIDENCE_LIMIT + 1,
        });
        if (rows.length > LISTENING_REVIEW_MAX_RETURNED_EVIDENCE_LIMIT) {
          throw new ListeningReviewRepositoryDataError();
        }

        const requestedRevisionIds = new Set(revisionIds);
        const rowsByRevisionId = new Map<string, Array<(typeof rows)[number]>>();
        for (const row of rows) {
          const revisionId = input.targetKind === "QUESTION" ? row.questionReviewId : row.deliveryCheckId;
          const hasOppositeRelation = input.targetKind === "QUESTION"
            ? row.deliveryCheckId !== null
            : row.questionReviewId !== null;
          if (revisionId === null || hasOppositeRelation || !requestedRevisionIds.has(revisionId)) {
            throw new ListeningReviewRepositoryDataError();
          }
          const revisionRows = rowsByRevisionId.get(revisionId) ?? [];
          if (revisionRows.length >= LISTENING_REVIEW_EVIDENCE_PER_REVISION_LIMIT) {
            throw new ListeningReviewRepositoryDataError();
          }
          revisionRows.push(row);
          rowsByRevisionId.set(revisionId, revisionRows);
        }

        const items = revisionIds.flatMap((revisionId) => (rowsByRevisionId.get(revisionId) ?? [])
          .map(evidenceForView)
          .reverse());
        return { items, truncated: false };
      });
    },
  };
}
