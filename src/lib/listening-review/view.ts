import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import type { ListeningDetailDiagnostics } from "@/lib/listening-review/detail-diagnostics";
import { validateCompletedChecklist } from "@/lib/listening-review/checklists";
import { ALLOWED_EVIDENCE_MIME_TYPES } from "@/lib/listening-review/input";
import {
  createListeningReviewViewRepository,
  LISTENING_REVIEW_DETAIL_REVISION_LIMIT,
  LISTENING_REVIEW_EVIDENCE_PER_REVISION_LIMIT,
} from "@/lib/listening-review/repository";
import type {
  ListeningReviewViewEvidence,
  ListeningReviewViewRepository,
  ListeningReviewViewRevision,
  ListeningReviewViewSession,
} from "@/lib/listening-review/repository";
import {
  readCanonicalListeningReviewSource,
  stableCanonicalJson,
} from "@/lib/listening-review/snapshot";
import type {
  CanonicalReviewSourceDto,
} from "@/lib/listening-review/snapshot";
import type { AllowedEvidenceMime } from "@/lib/listening-review/input";
import type {
  CanonicalListeningSnapshot,
  EvidenceKind,
  LearnerFlow,
  ListeningAssetId,
  RetentionStatus,
  ReviewResult,
  ReviewSessionState,
} from "@/lib/listening-review/types";

export type ContentReviewerCanonicalSourceDto = CanonicalReviewSourceDto;

export type DeliveryReviewerCanonicalSourceDto = {
  snapshot: CanonicalListeningSnapshot;
  cells: readonly {
    cellKey: string;
    assetId: ListeningAssetId;
    questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
    flow: LearnerFlow;
  }[];
};

export type CurrentReviewRevisionDto = {
  id: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  result: ReviewResult;
  checklist: Readonly<Record<string, boolean>>;
  note: string | null;
  submittedAt: string;
  stale: boolean;
  evidence: readonly EvidenceMetadataDto[];
};

export type EvidenceMetadataDto = {
  id: string;
  uploadId: string;
  kind: EvidenceKind;
  mimeType: AllowedEvidenceMime;
  byteLength: number;
  sha256: string;
  uploadedAt: string;
  retentionStatus: RetentionStatus;
};

export type ListeningReviewSessionView =
  | {
    kind: "CURRENT";
    sessionId: string;
    state: ReviewSessionState;
    version: number;
    canManageLifecycle: boolean;
    historyTruncated: boolean;
    audience: "CONTENT_REVIEWER" | "DELIVERY_REVIEWER";
    source: ContentReviewerCanonicalSourceDto | DeliveryReviewerCanonicalSourceDto;
    revisions: readonly CurrentReviewRevisionDto[];
  }
  | { kind: "STALE"; sessionId: string; state: ReviewSessionState; version: number; canManageLifecycle: boolean; reason: "CANONICAL_SOURCE_CHANGED" }
  | { kind: "SUMMARY_ONLY"; sessionId: string; state: ReviewSessionState; version: number; canManageLifecycle: boolean };

export class ListeningReviewViewError extends Error {
  constructor() {
    super("Không thể mở phiên duyệt Listening.");
    this.name = "ListeningReviewViewError";
  }
}

export type ListeningReviewViewDependencies = {
  readCanonicalSource?: typeof readCanonicalListeningReviewSource;
  repository?: ListeningReviewViewRepository;
  diagnostics?: ListeningDetailDiagnostics;
};

function exactSnapshot(stored: unknown, current: CanonicalListeningSnapshot): boolean {
  try {
    return stableCanonicalJson(stored) === stableCanonicalJson(current);
  } catch {
    return false;
  }
}

function audienceFor(session: ListeningReviewViewSession, actorUserId: string): "CONTENT_REVIEWER" | "DELIVERY_REVIEWER" | null {
  const assignment = session.assignments.find((candidate) => candidate.reviewerUserId === actorUserId);
  return assignment?.role ?? null;
}

function contentSource(source: CanonicalReviewSourceDto): ContentReviewerCanonicalSourceDto {
  return {
    snapshot: source.snapshot,
    questions: source.questions.map((question) => ({
      questionId: question.questionId,
      questionHash: question.questionHash,
      type: question.type,
      assetRef: question.assetRef,
      prompt: question.prompt,
      transcript: question.transcript,
      explanation: question.explanation,
      options: question.options.map((option) => ({ id: option.id, text: option.text })),
      answer: question.answer.kind === "MCQ"
        ? { kind: "MCQ", correctOptionId: question.answer.correctOptionId }
        : { kind: "SHORT_ANSWER", acceptedAnswers: [...question.answer.acceptedAnswers] },
    })),
  };
}

function deliverySource(snapshot: CanonicalListeningSnapshot): DeliveryReviewerCanonicalSourceDto {
  return {
    snapshot,
    cells: REPRESENTATIVE_DELIVERY_CELLS.map((cell) => ({
      cellKey: cell.cellKey,
      assetId: cell.assetId,
      questionType: cell.questionType,
      flow: cell.flow,
    })),
  };
}

function projectRevision(
  revision: ListeningReviewViewRevision,
  evidence: readonly ListeningReviewViewEvidence[],
): CurrentReviewRevisionDto {
  if (!revision.id || !revision.targetKey || !Number.isFinite(revision.submittedAt.valueOf())) throw new ListeningReviewViewError();
  if (revision.note !== null && (typeof revision.note !== "string" || revision.note.length > 2_000)) throw new ListeningReviewViewError();
  const checklist = validateCompletedChecklist(
    revision.targetKind === "QUESTION" ? "CONTENT" : "DELIVERY",
    { result: revision.result, checklist: revision.checklistJson },
  );
  if (!checklist.ok) throw new ListeningReviewViewError();
  const linkedEvidence = evidence.filter((candidate) => revision.targetKind === "QUESTION"
    ? candidate.questionReviewId === revision.id
    : candidate.deliveryCheckId === revision.id);
  if (linkedEvidence.length > LISTENING_REVIEW_EVIDENCE_PER_REVISION_LIMIT) throw new ListeningReviewViewError();
  return {
    id: revision.id,
    targetKind: revision.targetKind,
    targetKey: revision.targetKey,
    result: revision.result,
    checklist: checklist.checklist,
    note: revision.note,
    submittedAt: revision.submittedAt.toISOString(),
    stale: revision.stale,
    evidence: linkedEvidence.map(projectEvidence),
  };
}

function projectEvidence(evidence: ListeningReviewViewEvidence): EvidenceMetadataDto {
  if (!evidence.id || !evidence.uploadId
    || !ALLOWED_EVIDENCE_MIME_TYPES.includes(evidence.mimeType as AllowedEvidenceMime)
    || !Number.isSafeInteger(evidence.byteLength) || evidence.byteLength < 1
    || !/^[a-f0-9]{64}$/i.test(evidence.sha256)
    || !Number.isFinite(evidence.uploadedAt.valueOf())) throw new ListeningReviewViewError();
  return {
    id: evidence.id,
    uploadId: evidence.uploadId,
    kind: evidence.kind,
    mimeType: evidence.mimeType as AllowedEvidenceMime,
    byteLength: evidence.byteLength,
    sha256: evidence.sha256.toLowerCase(),
    uploadedAt: evidence.uploadedAt.toISOString(),
    retentionStatus: evidence.retentionStatus,
  };
}

/**
 * The session row is deliberately read before private review/evidence rows.
 * A canonical mismatch therefore produces a content-free stale result.
 */
export async function getListeningReviewSessionView(
  input: { actorUserId: string; sessionId: string },
  dependencies: ListeningReviewViewDependencies = {},
): Promise<ListeningReviewSessionView> {
  const readSource = dependencies.readCanonicalSource ?? readCanonicalListeningReviewSource;
  const repository = dependencies.repository ?? createListeningReviewViewRepository();
  const diagnostics = dependencies.diagnostics;
  let source: Awaited<ReturnType<typeof readCanonicalListeningReviewSource>>;
  try {
    source = await readSource();
  } catch (error) {
    diagnostics?.failure("DETAIL_DRAFT_SESSION_LOOKUP", "CANONICAL_SOURCE_READ_FAILED");
    throw error;
  }
  let session: ListeningReviewViewSession | null;
  try {
    session = await repository.readSessionForView({ sessionId: input.sessionId });
  } catch (error) {
    diagnostics?.failure("DETAIL_DRAFT_SESSION_LOOKUP", "SESSION_READ_FAILED");
    throw error;
  }
  if (!session || !Number.isSafeInteger(session.version) || session.version < 0) {
    diagnostics?.failure("DETAIL_DRAFT_SESSION_LOOKUP", "SESSION_INVALID");
    throw new ListeningReviewViewError();
  }
  diagnostics?.success("DETAIL_DRAFT_SESSION_LOOKUP");

  let canManageLifecycle: boolean;
  let snapshotMatches: boolean;
  let audience: ReturnType<typeof audienceFor>;
  try {
    canManageLifecycle = session.creatorUserId === input.actorUserId;
    snapshotMatches = exactSnapshot(session.snapshotJson, source.snapshot);
    audience = snapshotMatches ? audienceFor(session, input.actorUserId) : null;
    diagnostics?.success("DETAIL_SNAPSHOT_REVIEWER_STATE");
  } catch (error) {
    diagnostics?.failure("DETAIL_SNAPSHOT_REVIEWER_STATE", "SNAPSHOT_REVIEWER_STATE_FAILED");
    throw error;
  }
  if (!snapshotMatches) {
    const view = { kind: "STALE", sessionId: session.id, state: session.state, version: session.version, canManageLifecycle, reason: "CANONICAL_SOURCE_CHANGED" } as const;
    diagnostics?.success("DETAIL_VIEW_MODEL");
    return view;
  }

  if (!audience) {
    const view = { kind: "SUMMARY_ONLY", sessionId: session.id, state: session.state, version: session.version, canManageLifecycle } as const;
    diagnostics?.success("DETAIL_VIEW_MODEL");
    return view;
  }

  try {
  const audienceTargetKind = audience === "CONTENT_REVIEWER" ? "QUESTION" : "DELIVERY";
  const projectedSource = audience === "CONTENT_REVIEWER" ? contentSource(source.reviewDto) : deliverySource(source.snapshot);
  const targetKeys = audience === "CONTENT_REVIEWER"
    ? source.snapshot.questions.map((question) => question.questionId)
    : REPRESENTATIVE_DELIVERY_CELLS.map((cell) => cell.cellKey);
  const [revisionResult, latestRevisions] = await Promise.all([
    repository.listRevisionsForView({
      sessionId: session.id,
      targetKind: audienceTargetKind,
    }),
    repository.listLatestRevisionsByTargetForView({
      sessionId: session.id,
      targetKind: audienceTargetKind,
      targetKeys,
    }),
  ]);
  if (revisionResult.items.length > LISTENING_REVIEW_DETAIL_REVISION_LIMIT || latestRevisions.length > targetKeys.length) {
    throw new ListeningReviewViewError();
  }
  const targetKeySet = new Set(targetKeys);
  const revisionsById = new Map<string, ListeningReviewViewRevision>();
  for (const revision of [...revisionResult.items, ...latestRevisions]) {
    if (revision.targetKind === audienceTargetKind && targetKeySet.has(revision.targetKey)) {
      revisionsById.set(revision.id, revision);
    }
  }
  const audienceRevisions = [...revisionsById.values()].sort((left, right) => (
    left.submittedAt.valueOf() - right.submittedAt.valueOf() || left.id.localeCompare(right.id, "en")
  ));
  const evidenceResult = audienceRevisions.length > 0
    ? await repository.listEvidenceForView({
      sessionId: session.id,
      targetKind: audienceTargetKind,
      revisionIds: audienceRevisions.map((revision) => revision.id),
    })
    : { items: [], truncated: false };
  const projectedRevisions = audienceRevisions
    .map((revision) => projectRevision(revision, evidenceResult.items));
  const view = {
    kind: "CURRENT",
    sessionId: session.id,
    state: session.state,
    version: session.version,
    canManageLifecycle,
    historyTruncated: revisionResult.truncated || evidenceResult.truncated,
    audience,
    source: projectedSource,
    revisions: projectedRevisions,
  } as const;
  diagnostics?.success("DETAIL_VIEW_MODEL");
  return view;
  } catch (error) {
    diagnostics?.failure("DETAIL_VIEW_MODEL", "VIEW_MODEL_FAILED");
    throw error;
  }
}

export { readCanonicalListeningReviewSource } from "@/lib/listening-review/snapshot";
