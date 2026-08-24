import { createHash } from "node:crypto";

import type { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

import { CONTENT_CHECKLIST_KEYS, DELIVERY_CHECKLIST_KEYS } from "@/lib/listening-review/checklists";
import {
  DELIVERY_REQUIREMENTS,
  REPRESENTATIVE_DELIVERY_CELLS,
  evaluateDeliveryCoverage,
} from "@/lib/listening-review/coverage";
import {
  createEvidencePathname,
  verifyEvidenceStream,
} from "@/lib/listening-review/evidence-policy";
import {
  createFakePrivateEvidenceStore,
  type PrivateEvidenceStore,
} from "@/lib/listening-review/evidence-store";
import type {
  BoundedListeningReviewRows,
  ListeningReviewRepository,
  ListeningReviewSessionSummary,
  ListeningReviewUserIdentity,
  ListeningReviewViewEvidence,
  ListeningReviewViewRepository,
  ListeningReviewViewRevision,
  ListeningReviewViewSession,
  LockedListeningDeliveryCheck,
  LockedListeningEvidenceRef,
  LockedListeningQuestionReview,
  LockedListeningReviewSession,
  StoredIdempotencyResult,
  VerifiedEvidenceUpload,
} from "@/lib/listening-review/repository";
import { ListeningReviewService } from "@/lib/listening-review/service";
import {
  readCanonicalListeningSnapshot,
  stableCanonicalJson,
  type CanonicalReviewSourceDto,
} from "@/lib/listening-review/snapshot";
import type {
  CanonicalListeningSnapshot,
  ContentChecklistKey,
  DeliveryChecklistKey,
  ReviewChecklist,
} from "@/lib/listening-review/types";
import { getListeningReviewSessionView } from "@/lib/listening-review/view";

const NOW = new Date("2026-08-22T12:00:00.000Z");
const SESSION_ID = "synthetic-session-1";
const CONTENT_ADMIN_ID = "synthetic-content-admin";
const DELIVERY_ADMIN_ID = "synthetic-delivery-admin";
const CONTENT_REVIEWER_CODE = "SYNTH_CONTENT_01";
const DELIVERY_REVIEWER_CODE = "SYNTH_DELIVERY_01";

const PRIVATE = Object.freeze({
  contentDisplayName: "PRIVATE_CONTENT_DISPLAY_NAME_SENTINEL",
  deliveryDisplayName: "PRIVATE_DELIVERY_DISPLAY_NAME_SENTINEL",
  questionNote: "PRIVATE_QUESTION_NOTE_SENTINEL",
  deliveryNote: "PRIVATE_DELIVERY_NOTE_SENTINEL",
  transcript: "PRIVATE_TRANSCRIPT_SENTINEL",
  answer: "PRIVATE_ANSWER_SENTINEL",
  explanation: "PRIVATE_EXPLANATION_SENTINEL",
  providerUrl: "https://private-provider.invalid/PRIVATE_PROVIDER_URL_SENTINEL",
  providerToken: "PRIVATE_PROVIDER_TOKEN_SENTINEL",
  retention: "PRIVATE_RETENTION_SENTINEL",
});

const PRIVATE_KEYS = new Set([
  "reviewerUserId",
  "reviewerDisplayName",
  "note",
  "checklist",
  "checklistJson",
  "transcript",
  "answer",
  "explanation",
  "objectPathname",
  "providerUrl",
  "providerToken",
  "retentionStatus",
]);

const PRIVATE_VALUES = new Set([
  CONTENT_ADMIN_ID,
  DELIVERY_ADMIN_ID,
  ...Object.values(PRIVATE),
]);

const EXPECTED_REQUIREMENTS = [
  "ASSET_01", "ASSET_02", "LISTENING_MCQ", "LISTENING_SHORT_ANSWER",
  "FLOW_PRACTICE", "FLOW_DIAGNOSTIC", "FLOW_CONTEST",
  "BROWSER_CHROME", "BROWSER_EDGE", "BROWSER_FIREFOX", "BROWSER_SAFARI",
  "OS_ANDROID", "OS_IOS", "PHYSICAL_ANDROID", "PHYSICAL_IOS",
  "CLOUD_DEVICE", "AT_NVDA_WINDOWS", "AT_VOICEOVER_MACOS_OR_IOS", "AT_TALKBACK_ANDROID",
] as const;

const contentChecklist = Object.freeze(Object.fromEntries(
  CONTENT_CHECKLIST_KEYS.map((key) => [key, true]),
)) as ReviewChecklist<ContentChecklistKey>;

const deliveryChecklist = Object.freeze(Object.fromEntries(
  DELIVERY_CHECKLIST_KEYS.map((key) => [key, true]),
)) as ReviewChecklist<DeliveryChecklistKey>;

type VerifiedUploadRecord = VerifiedEvidenceUpload & {
  sessionId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  consumed: boolean;
};

type PrivateQuestionReviewRow = LockedListeningQuestionReview & {
  reviewerDisplayName: string;
  transcript: string;
  answer: string;
  explanation: string;
};

type PrivateDeliveryCheckRow = LockedListeningDeliveryCheck & {
  reviewerDisplayName: string;
};

type PrivateEvidenceRefRow = LockedListeningEvidenceRef & {
  objectPathname: string;
  providerUrl: string;
  providerToken: string;
  retentionStatus: string;
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function idempotencyMapKey(actorUserId: string, idempotencyKey: string): string {
  return `${actorUserId}:${idempotencyKey}`;
}

function requireSession(
  sessions: Map<string, LockedListeningReviewSession>,
  sessionId: string,
): LockedListeningReviewSession {
  const session = sessions.get(sessionId);
  if (!session) throw new Error("Synthetic repository session is unavailable.");
  return session;
}

class SyntheticListeningReviewRepository implements ListeningReviewRepository, ListeningReviewViewRepository {
  private readonly sessions = new Map<string, LockedListeningReviewSession>();
  private readonly users = new Map<string, ListeningReviewUserIdentity>();
  private readonly idempotency = new Map<string, StoredIdempotencyResult>();
  private readonly reservations = new Map<string, Omit<StoredIdempotencyResult, "status" | "resultJson">>();
  private readonly uploads = new Map<string, VerifiedUploadRecord>();
  private readonly viewEvidence: ListeningReviewViewEvidence[] = [];

  addCurrentAdmin(identity: ListeningReviewUserIdentity): void {
    this.users.set(identity.id, clone(identity));
  }

  isCurrentAdmin(userId: string): boolean {
    return this.users.get(userId)?.role === "ADMIN";
  }

  registerVerifiedUpload(upload: VerifiedUploadRecord): void {
    this.uploads.set(upload.id, clone(upload));
  }

  currentSession(): LockedListeningReviewSession {
    return clone(requireSession(this.sessions, SESSION_ID));
  }

  async listSessions(): Promise<BoundedListeningReviewRows<ListeningReviewSessionSummary>> {
    return {
      items: [...this.sessions.values()].map((session) => ({
        id: session.id,
        state: session.state,
        version: session.version,
        creatorUserId: session.creatorUserId,
        updatedAt: NOW.toISOString(),
        assignments: session.assignments.map((assignment) => ({ role: assignment.role })),
      })),
      truncated: false,
    };
  }

  async findIdempotency(
    _tx: Prisma.TransactionClient,
    input: { actorUserId: string; idempotencyKey: string },
  ): Promise<StoredIdempotencyResult | null> {
    return clone(this.idempotency.get(idempotencyMapKey(input.actorUserId, input.idempotencyKey)) ?? null);
  }

  async reserveIdempotency(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["reserveIdempotency"]>[1],
  ): Promise<void> {
    this.reservations.set(idempotencyMapKey(input.actorUserId, input.idempotencyKey), {
      action: input.action,
      sessionId: input.sessionId,
      requestDigest: input.requestDigest,
    });
  }

  async completeIdempotency(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["completeIdempotency"]>[1],
  ): Promise<void> {
    const key = idempotencyMapKey(input.actorUserId, input.idempotencyKey);
    const reservation = this.reservations.get(key);
    if (!reservation) throw new Error("Synthetic idempotency reservation is unavailable.");
    this.idempotency.set(key, {
      status: "COMPLETED",
      ...reservation,
      resultJson: clone(input.resultJson),
    });
  }

  async createSessionRecord(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["createSessionRecord"]>[1],
  ): Promise<{ sessionId: string }> {
    const session: LockedListeningReviewSession & {
      providerToken: string;
      retentionStatus: string;
    } = {
      id: SESSION_ID,
      state: "DRAFT",
      version: 0,
      packId: input.snapshot.packId,
      packHash: input.snapshot.packHash,
      gitCommitSha: input.snapshot.gitCommitSha,
      snapshotJson: clone(input.snapshot) as unknown as Prisma.JsonValue,
      creatorUserId: input.creatorUserId,
      finalizedAt: null,
      assignments: [],
      questionReviews: [],
      deliveryChecks: [],
      evidenceRefs: [],
      providerToken: PRIVATE.providerToken,
      retentionStatus: PRIVATE.retention,
    };
    this.sessions.set(session.id, session);
    return { sessionId: session.id };
  }

  async lockSessionAggregate(
    _tx: Prisma.TransactionClient,
    input: { sessionId: string },
  ): Promise<LockedListeningReviewSession | null> {
    return clone(this.sessions.get(input.sessionId) ?? null);
  }

  async getUserIdentity(
    _tx: Prisma.TransactionClient,
    input: { userId: string },
  ): Promise<ListeningReviewUserIdentity | null> {
    return clone(this.users.get(input.userId) ?? null);
  }

  async upsertAssignment(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["upsertAssignment"]>[1],
  ): Promise<void> {
    const session = requireSession(this.sessions, input.sessionId);
    session.assignments = session.assignments.filter((assignment) => assignment.role !== input.role);
    session.assignments.push({
      id: `assignment-${input.role.toLocaleLowerCase("en")}`,
      role: input.role,
      reviewerUserId: input.reviewerUserId,
      reviewerCode: input.reviewerCode,
    });
  }

  async transitionSessionState(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["transitionSessionState"]>[1],
  ): Promise<void> {
    const session = requireSession(this.sessions, input.sessionId);
    session.state = input.state;
    session.version += 1;
    if (input.state === "FINALIZED") session.finalizedAt = new Date(input.at);
  }

  async createQuestionReview(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["createQuestionReview"]>[1],
  ): Promise<{ reviewId: string }> {
    const session = requireSession(this.sessions, input.sessionId);
    const reviewId = `question-review-${session.questionReviews.length + 1}`;
    const row: PrivateQuestionReviewRow = {
      id: reviewId,
      questionId: input.questionId,
      questionHash: input.questionHash,
      revision: input.revision,
      role: input.role,
      reviewerUserId: input.reviewerUserId,
      reviewerCode: input.reviewerCode,
      result: input.result,
      checklistJson: clone(input.checklistJson),
      note: input.note,
      verifiedEvidenceCount: input.verifiedEvidenceCount,
      submittedAt: new Date(input.submittedAt),
      reviewerDisplayName: input.reviewerDisplayName,
      transcript: PRIVATE.transcript,
      answer: PRIVATE.answer,
      explanation: PRIVATE.explanation,
    };
    session.questionReviews.push(row);
    return { reviewId };
  }

  async createDeliveryCheck(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["createDeliveryCheck"]>[1],
  ): Promise<{ deliveryCheckId: string }> {
    const session = requireSession(this.sessions, input.sessionId);
    const deliveryCheckId = `delivery-check-${session.deliveryChecks.length + 1}`;
    const row: PrivateDeliveryCheckRow = {
      id: deliveryCheckId,
      cellKey: input.cellKey,
      assetId: input.assetId,
      questionType: input.questionType,
      flow: input.flow,
      browser: input.browser,
      operatingSystem: input.operatingSystem,
      deviceClass: input.deviceClass,
      environment: input.environment,
      assistiveTechnology: input.assistiveTechnology,
      stale: input.stale,
      revision: input.revision,
      role: input.role,
      reviewerUserId: input.reviewerUserId,
      reviewerCode: input.reviewerCode,
      result: input.result,
      checklistJson: clone(input.checklistJson),
      note: input.note,
      verifiedEvidenceCount: input.verifiedEvidenceCount,
      submittedAt: new Date(input.submittedAt),
      reviewerDisplayName: input.reviewerDisplayName,
    };
    session.deliveryChecks.push(row);
    return { deliveryCheckId };
  }

  async lockVerifiedUploadsForSubmission(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["lockVerifiedUploadsForSubmission"]>[1],
  ): Promise<VerifiedEvidenceUpload[]> {
    return input.uploadIds.flatMap((uploadId) => {
      const upload = this.uploads.get(uploadId);
      if (!upload
        || upload.consumed
        || upload.sessionId !== input.sessionId
        || upload.uploaderUserId !== input.actorUserId
        || upload.targetKind !== input.targetKind
        || upload.targetKey !== input.targetKey) return [];
      return [{
        id: upload.id,
        kind: upload.kind,
        objectPathname: upload.objectPathname,
        mimeType: upload.mimeType,
        byteLength: upload.byteLength,
        sha256: upload.sha256,
        uploaderUserId: upload.uploaderUserId,
      }];
    });
  }

  async createEvidenceRefs(
    _tx: Prisma.TransactionClient,
    input: Parameters<ListeningReviewRepository["createEvidenceRefs"]>[1],
  ): Promise<void> {
    const session = requireSession(this.sessions, input.sessionId);
    for (const upload of input.uploads) {
      const storedUpload = this.uploads.get(upload.id);
      if (!storedUpload || storedUpload.consumed) throw new Error("Synthetic verified upload is unavailable.");
      storedUpload.consumed = true;
      const evidenceId = `evidence-${this.viewEvidence.length + 1}`;
      const evidenceRef: PrivateEvidenceRefRow = {
        id: evidenceId,
        uploadId: upload.id,
        questionReviewId: input.questionReviewId,
        deliveryCheckId: input.deliveryCheckId,
        objectPathname: upload.objectPathname,
        providerUrl: PRIVATE.providerUrl,
        providerToken: PRIVATE.providerToken,
        retentionStatus: PRIVATE.retention,
      };
      session.evidenceRefs.push(evidenceRef);
      this.viewEvidence.push({
        id: evidenceId,
        uploadId: upload.id,
        questionReviewId: input.questionReviewId,
        deliveryCheckId: input.deliveryCheckId,
        kind: upload.kind,
        mimeType: upload.mimeType,
        byteLength: upload.byteLength,
        sha256: upload.sha256,
        uploadedAt: new Date(NOW),
        retentionStatus: "ACTIVE",
      });
    }
  }

  async incrementSessionVersion(
    _tx: Prisma.TransactionClient,
    input: { sessionId: string },
  ): Promise<void> {
    requireSession(this.sessions, input.sessionId).version += 1;
  }

  async readSessionForView(input: { sessionId: string }): Promise<ListeningReviewViewSession | null> {
    const session = this.sessions.get(input.sessionId);
    if (!session) return null;
    return clone({
      id: session.id,
      state: session.state,
      version: session.version,
      creatorUserId: session.creatorUserId,
      snapshotJson: session.snapshotJson,
      assignments: session.assignments.map((assignment) => ({
        role: assignment.role,
        reviewerUserId: assignment.reviewerUserId,
      })),
    });
  }

  private revisionsFor(sessionId: string, targetKind: "QUESTION" | "DELIVERY"): ListeningReviewViewRevision[] {
    const session = requireSession(this.sessions, sessionId);
    if (targetKind === "QUESTION") {
      return session.questionReviews.map((review) => ({
        id: review.id,
        targetKind,
        targetKey: review.questionId,
        result: review.result,
        checklistJson: clone(review.checklistJson),
        note: review.note,
        submittedAt: new Date(review.submittedAt),
        stale: false,
      }));
    }
    return session.deliveryChecks.map((check) => ({
      id: check.id,
      targetKind,
      targetKey: check.cellKey,
      result: check.result,
      checklistJson: clone(check.checklistJson),
      note: check.note,
      submittedAt: new Date(check.submittedAt),
      stale: check.stale,
    }));
  }

  async listRevisionsForView(input: {
    sessionId: string;
    targetKind: "QUESTION" | "DELIVERY";
  }): Promise<BoundedListeningReviewRows<ListeningReviewViewRevision>> {
    return { items: clone(this.revisionsFor(input.sessionId, input.targetKind)), truncated: false };
  }

  async listLatestRevisionsByTargetForView(input: {
    sessionId: string;
    targetKind: "QUESTION" | "DELIVERY";
    targetKeys: readonly string[];
  }): Promise<readonly ListeningReviewViewRevision[]> {
    const revisions = this.revisionsFor(input.sessionId, input.targetKind);
    return input.targetKeys.flatMap((targetKey) => {
      const matches = revisions.filter((revision) => revision.targetKey === targetKey);
      return matches.length === 0 ? [] : [matches.at(-1)!];
    });
  }

  async listEvidenceForView(input: {
    sessionId: string;
    targetKind: "QUESTION" | "DELIVERY";
    revisionIds: readonly string[];
  }): Promise<BoundedListeningReviewRows<ListeningReviewViewEvidence>> {
    requireSession(this.sessions, input.sessionId);
    const revisionIds = new Set(input.revisionIds);
    const items = this.viewEvidence.filter((evidence) => input.targetKind === "QUESTION"
      ? evidence.questionReviewId !== null && revisionIds.has(evidence.questionReviewId)
      : evidence.deliveryCheckId !== null && revisionIds.has(evidence.deliveryCheckId));
    return { items: clone(items), truncated: false };
  }
}

function makeSyntheticSnapshot(canonical: CanonicalListeningSnapshot): CanonicalListeningSnapshot {
  const synthetic = clone(canonical);
  return {
    ...synthetic,
    gitCommitSha: "1".repeat(40),
    packHash: "9".repeat(64),
    questions: synthetic.questions.map((question, index) => ({
      ...question,
      questionId: `synthetic-listening-question-${index + 1}`,
      problemSlug: index < 4 ? "synthetic-listening-mcq" : "synthetic-listening-short-answer",
      orderIndex: index,
      questionHash: (index + 1).toString(16).repeat(64).slice(0, 64),
    })),
  };
}

function makeSyntheticReviewSource(snapshot: CanonicalListeningSnapshot): CanonicalReviewSourceDto {
  return {
    snapshot,
    questions: snapshot.questions.map((question, index) => ({
      questionId: question.questionId,
      questionHash: question.questionHash,
      type: question.type,
      assetRef: question.assetRef,
      prompt: `Synthetic Listening prompt ${index + 1}`,
      transcript: `${PRIVATE.transcript}:${index + 1}`,
      explanation: `${PRIVATE.explanation}:${index + 1}`,
      options: question.type === "LISTENING_MCQ"
        ? [{ id: "A", text: "Synthetic option A" }, { id: "B", text: "Synthetic option B" }]
        : [],
      answer: question.type === "LISTENING_MCQ"
        ? { kind: "MCQ", correctOptionId: "A" }
        : { kind: "SHORT_ANSWER", acceptedAnswers: [`${PRIVATE.answer}:${index + 1}`] },
    })),
  };
}

async function registerEvidence(input: {
  store: PrivateEvidenceStore;
  repository: SyntheticListeningReviewRepository;
  uploadId: string;
  actorUserId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
}): Promise<void> {
  const pathname = createEvidencePathname({
    sessionId: SESSION_ID,
    uploadId: input.uploadId,
    kind: "TEXT_LOG",
  });
  const stored = await input.store.read({ pathname, useCache: false });
  if (!stored) throw new Error("Synthetic evidence fixture is unavailable.");
  const metadata = await verifyEvidenceStream({
    kind: "TEXT_LOG",
    declaredMime: stored.contentType,
    stream: stored.stream,
  });
  expect(metadata.byteLength).toBe(stored.size);
  input.repository.registerVerifiedUpload({
    id: input.uploadId,
    kind: metadata.kind,
    objectPathname: pathname,
    mimeType: metadata.mimeType,
    byteLength: metadata.byteLength,
    sha256: metadata.sha256,
    uploaderUserId: input.actorUserId,
    sessionId: SESSION_ID,
    targetKind: input.targetKind,
    targetKey: input.targetKey,
    consumed: false,
  });
}

function scanPrivateSentinels(value: unknown, path = "$", findings: string[] = []): readonly string[] {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanPrivateSentinels(entry, `${path}[${index}]`, findings));
    return findings;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      if (PRIVATE_KEYS.has(key)) findings.push(`${path}.${key}:key`);
      scanPrivateSentinels(entry, `${path}.${key}`, findings);
    }
    return findings;
  }
  if (typeof value === "string") {
    for (const sentinel of PRIVATE_VALUES) {
      if (value.includes(sentinel)) findings.push(`${path}:value:${sentinel}`);
    }
  }
  return findings;
}

describe("synthetic complete Listening review workflow", () => {
  it("runs all nine steps through real policy, service, fakes, view, and byte-exact registry export", async () => {
    const canonical = await readCanonicalListeningSnapshot({
      rootDir: process.cwd(),
      gitCommitSha: "f".repeat(40),
    });
    const canonicalBefore = stableCanonicalJson(canonical);
    const syntheticSnapshot = makeSyntheticSnapshot(canonical);
    expect(syntheticSnapshot).not.toBe(canonical);
    expect(syntheticSnapshot.questions).not.toBe(canonical.questions);
    expect(syntheticSnapshot.questions).toHaveLength(8);
    expect(stableCanonicalJson(canonical)).toBe(canonicalBefore);
    expect(syntheticSnapshot.questions.every((question) => question.questionId.startsWith("synthetic-"))).toBe(true);

    const repository = new SyntheticListeningReviewRepository();
    repository.addCurrentAdmin({
      id: CONTENT_ADMIN_ID,
      email: "synthetic-content@example.invalid",
      role: "ADMIN",
      displayName: PRIVATE.contentDisplayName,
    });
    repository.addCurrentAdmin({
      id: DELIVERY_ADMIN_ID,
      email: "synthetic-delivery@example.invalid",
      role: "ADMIN",
      displayName: PRIVATE.deliveryDisplayName,
    });
    const snapshotReads: CanonicalListeningSnapshot[] = [];
    const tx = { syntheticTransaction: true } as unknown as Prisma.TransactionClient;
    const service = new ListeningReviewService({
      prisma: {
        async $transaction<T>(callback: (transaction: Prisma.TransactionClient) => Promise<T>): Promise<T> {
          return callback(tx);
        },
      },
      repository,
      authorizeAdmin: (async (transaction: Prisma.TransactionClient, actorUserId: string) => {
        void transaction;
        if (!repository.isCurrentAdmin(actorUserId)) throw new Error("Synthetic admin denied.");
        return { id: actorUserId };
      }) as never,
      readCanonicalSnapshot: async () => {
        const fresh = clone(syntheticSnapshot);
        snapshotReads.push(fresh);
        return fresh;
      },
      now: () => new Date(NOW),
      ownerEmail: null,
    });

    await expect(service.createSession({
      actorUserId: CONTENT_ADMIN_ID,
      idempotencyKey: "synthetic-create-session",
    })).resolves.toEqual({ sessionId: SESSION_ID });
    expect(repository.currentSession().snapshotJson).toEqual(syntheticSnapshot);
    expect(repository.currentSession().snapshotJson).not.toBe(syntheticSnapshot);

    await service.assignReviewer({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
      role: "CONTENT_REVIEWER",
      reviewerUserId: CONTENT_ADMIN_ID,
      reviewerCode: CONTENT_REVIEWER_CODE,
      expectedVersion: 0,
      idempotencyKey: "synthetic-assign-content",
    });
    await service.assignReviewer({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
      role: "DELIVERY_REVIEWER",
      reviewerUserId: DELIVERY_ADMIN_ID,
      reviewerCode: DELIVERY_REVIEWER_CODE,
      expectedVersion: 1,
      idempotencyKey: "synthetic-assign-delivery",
    });
    const assignments = repository.currentSession().assignments;
    expect(assignments.map((assignment) => [assignment.role, assignment.reviewerUserId])).toEqual([
      ["CONTENT_REVIEWER", CONTENT_ADMIN_ID],
      ["DELIVERY_REVIEWER", DELIVERY_ADMIN_ID],
    ]);
    expect(new Set(assignments.map((assignment) => assignment.reviewerUserId)).size).toBe(2);

    await service.transitionSession({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
      action: "START",
      expectedVersion: 2,
      idempotencyKey: "synthetic-start",
    });
    expect(repository.currentSession()).toMatchObject({ state: "IN_REVIEW", version: 3 });

    const minimalDeliveryCells = REPRESENTATIVE_DELIVERY_CELLS.slice(0, 4);
    const completeCoverage = evaluateDeliveryCoverage(minimalDeliveryCells.map((cell) => ({
      ...cell,
      result: "PASS",
      stale: false,
    })));
    expect(completeCoverage).toEqual({ complete: true, missing: [], satisfied: EXPECTED_REQUIREMENTS });
    expect(DELIVERY_REQUIREMENTS).toEqual(EXPECTED_REQUIREMENTS);
    for (let omitted = 0; omitted < minimalDeliveryCells.length; omitted += 1) {
      const reduced = minimalDeliveryCells.filter((_cell, index) => index !== omitted).map((cell) => ({
        ...cell,
        result: "PASS" as const,
        stale: false,
      }));
      expect(evaluateDeliveryCoverage(reduced).complete).toBe(false);
    }

    const evidenceEntries = [
      ...syntheticSnapshot.questions.map((_question, index) => ({
        pathname: createEvidencePathname({
          sessionId: SESSION_ID,
          uploadId: `content-proof-${index + 1}`,
          kind: "TEXT_LOG",
        }),
        contentType: "text/plain" as const,
        bytes: new TextEncoder().encode(`Synthetic content evidence ${index + 1}; ${PRIVATE.providerToken}\n`),
      })),
      ...minimalDeliveryCells.map((_cell, index) => ({
        pathname: createEvidencePathname({
          sessionId: SESSION_ID,
          uploadId: `delivery-proof-${index + 1}`,
          kind: "TEXT_LOG",
        }),
        contentType: "text/plain" as const,
        bytes: new TextEncoder().encode(`Synthetic delivery evidence ${index + 1}; ${PRIVATE.providerToken}\n`),
      })),
    ];
    const evidenceStore = createFakePrivateEvidenceStore(evidenceEntries);

    for (const [index, question] of syntheticSnapshot.questions.entries()) {
      const uploadId = `content-proof-${index + 1}`;
      await registerEvidence({
        store: evidenceStore,
        repository,
        uploadId,
        actorUserId: CONTENT_ADMIN_ID,
        targetKind: "QUESTION",
        targetKey: question.questionId,
      });
      await expect(service.submitQuestionReview({
        actorUserId: CONTENT_ADMIN_ID,
        sessionId: SESSION_ID,
        questionId: question.questionId,
        result: "PASS",
        checklist: contentChecklist,
        note: index === 0 ? PRIVATE.questionNote : null,
        verifiedUploadIds: [uploadId],
        expectedVersion: 3 + index,
        idempotencyKey: `synthetic-question-review-${index + 1}`,
      })).resolves.toEqual({ revision: 1 });
    }
    expect(repository.currentSession().questionReviews).toHaveLength(8);
    expect(repository.currentSession().questionReviews.every((review) => (
      review.result === "PASS" && review.verifiedEvidenceCount === 1
    ))).toBe(true);

    for (const [index, cell] of minimalDeliveryCells.entries()) {
      const uploadId = `delivery-proof-${index + 1}`;
      await registerEvidence({
        store: evidenceStore,
        repository,
        uploadId,
        actorUserId: DELIVERY_ADMIN_ID,
        targetKind: "DELIVERY",
        targetKey: cell.cellKey,
      });
      await expect(service.submitDeliveryCheck({
        actorUserId: DELIVERY_ADMIN_ID,
        sessionId: SESSION_ID,
        ...cell,
        result: "PASS",
        checklist: deliveryChecklist,
        note: index === 0 ? PRIVATE.deliveryNote : null,
        verifiedUploadIds: [uploadId],
        expectedVersion: 11 + index,
        idempotencyKey: `synthetic-delivery-review-${index + 1}`,
      })).resolves.toEqual({ revision: 1 });
    }
    expect(repository.currentSession().deliveryChecks).toHaveLength(4);
    expect(repository.currentSession().evidenceRefs).toHaveLength(12);

    await service.transitionSession({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
      action: "READY_FOR_SIGN_OFF",
      expectedVersion: 15,
      idempotencyKey: "synthetic-ready",
    });
    expect(repository.currentSession()).toMatchObject({ state: "READY_FOR_SIGN_OFF", version: 16 });

    const lastSnapshotBeforeFinalize = snapshotReads.at(-1)!;
    const readsBeforeFinalize = snapshotReads.length;
    await service.transitionSession({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
      action: "FINALIZED",
      expectedVersion: 16,
      idempotencyKey: "synthetic-finalize",
    });
    expect(snapshotReads).toHaveLength(readsBeforeFinalize + 1);
    expect(snapshotReads.at(-1)).not.toBe(lastSnapshotBeforeFinalize);
    expect(stableCanonicalJson(snapshotReads.at(-1))).toBe(stableCanonicalJson(lastSnapshotBeforeFinalize));
    expect(repository.currentSession()).toMatchObject({
      state: "FINALIZED",
      version: 17,
      finalizedAt: NOW,
    });

    const syntheticReviewSource = makeSyntheticReviewSource(syntheticSnapshot);
    const readCanonicalSource = async () => {
      const freshSnapshot = clone(syntheticSnapshot);
      return {
        snapshot: freshSnapshot,
        reviewDto: {
          ...clone(syntheticReviewSource),
          snapshot: freshSnapshot,
        },
      };
    };
    const contentView = await getListeningReviewSessionView({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
    }, { repository, readCanonicalSource });
    expect(contentView).toMatchObject({
      kind: "CURRENT",
      audience: "CONTENT_REVIEWER",
      state: "FINALIZED",
    });
    if (contentView.kind !== "CURRENT") throw new Error("Synthetic content view is not current.");
    expect(contentView.revisions).toHaveLength(8);
    expect(JSON.stringify(contentView.source)).toContain(PRIVATE.transcript);

    const deliveryView = await getListeningReviewSessionView({
      actorUserId: DELIVERY_ADMIN_ID,
      sessionId: SESSION_ID,
    }, { repository, readCanonicalSource });
    expect(deliveryView).toMatchObject({
      kind: "CURRENT",
      audience: "DELIVERY_REVIEWER",
      state: "FINALIZED",
    });
    if (deliveryView.kind !== "CURRENT") throw new Error("Synthetic delivery view is not current.");
    expect(deliveryView.revisions).toHaveLength(4);
    expect(scanPrivateSentinels(deliveryView.source)).toEqual([]);

    const firstExport = await service.exportRegistry({
      actorUserId: CONTENT_ADMIN_ID,
      sessionId: SESSION_ID,
    });
    const secondExport = await service.exportRegistry({
      actorUserId: DELIVERY_ADMIN_ID,
      sessionId: SESSION_ID,
    });
    expect([...firstExport.bytes]).toEqual([...secondExport.bytes]);
    expect(firstExport.sha256).toBe(secondExport.sha256);

    const expectedRegistry = {
      deliveryCoverage: EXPECTED_REQUIREMENTS.map((requirement) => ({ requirement, result: "PASS" })),
      finalizedAt: NOW.toISOString(),
      gitCommitSha: syntheticSnapshot.gitCommitSha,
      packHash: syntheticSnapshot.packHash,
      packId: "phase2-listening-pilot-001",
      questionReviews: syntheticSnapshot.questions.map((question) => ({
        questionHash: question.questionHash,
        questionId: question.questionId,
        result: "PASS",
        submittedAt: NOW.toISOString(),
      })),
      reviewers: [
        { code: CONTENT_REVIEWER_CODE, role: "CONTENT_REVIEWER" },
        { code: DELIVERY_REVIEWER_CODE, role: "DELIVERY_REVIEWER" },
      ],
      schemaVersion: 1,
    };
    const expectedBytes = new TextEncoder().encode(`${JSON.stringify(expectedRegistry)}\n`);
    const expectedHash = createHash("sha256").update(expectedBytes).digest("hex");
    expect([...firstExport.bytes]).toEqual([...expectedBytes]);
    expect(firstExport.sha256).toBe(expectedHash);

    const registryText = new TextDecoder().decode(firstExport.bytes);
    expect(registryText.endsWith("\n")).toBe(true);
    expect(registryText.charCodeAt(0)).not.toBe(0xfeff);
    const registry = JSON.parse(registryText) as unknown;
    expect(scanPrivateSentinels(registry)).toEqual([]);
  });
});
