import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import { ALLOWED_EVIDENCE_MIME_TYPES } from "@/lib/listening-review/input";
import {
  createListeningReviewViewRepository,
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
  submittedAt: string;
  stale: boolean;
};

export type EvidenceMetadataDto = {
  id: string;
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
    audience: "CONTENT_REVIEWER" | "DELIVERY_REVIEWER";
    source: ContentReviewerCanonicalSourceDto | DeliveryReviewerCanonicalSourceDto;
    revisions: readonly CurrentReviewRevisionDto[];
    evidence: readonly EvidenceMetadataDto[];
  }
  | { kind: "STALE"; sessionId: string; state: ReviewSessionState; version: number; reason: "CANONICAL_SOURCE_CHANGED" }
  | { kind: "SUMMARY_ONLY"; sessionId: string; state: ReviewSessionState; version: number };

export class ListeningReviewViewError extends Error {
  constructor() {
    super("Không thể mở phiên duyệt Listening.");
    this.name = "ListeningReviewViewError";
  }
}

export type ListeningReviewViewDependencies = {
  readCanonicalSource?: typeof readCanonicalListeningReviewSource;
  repository?: ListeningReviewViewRepository;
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

function projectRevision(revision: ListeningReviewViewRevision): CurrentReviewRevisionDto {
  if (!revision.id || !revision.targetKey || !Number.isFinite(revision.submittedAt.valueOf())) throw new ListeningReviewViewError();
  return {
    id: revision.id,
    targetKind: revision.targetKind,
    targetKey: revision.targetKey,
    result: revision.result,
    submittedAt: revision.submittedAt.toISOString(),
    stale: revision.stale,
  };
}

function projectEvidence(evidence: ListeningReviewViewEvidence): EvidenceMetadataDto {
  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(evidence.mimeType as AllowedEvidenceMime)
    || !Number.isSafeInteger(evidence.byteLength) || evidence.byteLength < 1
    || !/^[a-f0-9]{64}$/i.test(evidence.sha256)
    || !Number.isFinite(evidence.uploadedAt.valueOf())) throw new ListeningReviewViewError();
  return {
    id: evidence.id,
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
  const source = await readSource();
  const session = await repository.readSessionForView({ sessionId: input.sessionId });
  if (!session) throw new ListeningReviewViewError();
  if (!Number.isSafeInteger(session.version) || session.version < 0) throw new ListeningReviewViewError();

  if (!exactSnapshot(session.snapshotJson, source.snapshot)) {
    return { kind: "STALE", sessionId: session.id, state: session.state, version: session.version, reason: "CANONICAL_SOURCE_CHANGED" };
  }

  const audience = audienceFor(session, input.actorUserId);
  if (!audience) return { kind: "SUMMARY_ONLY", sessionId: session.id, state: session.state, version: session.version };

  const [revisions, evidence] = await Promise.all([
    repository.listRevisionsForView({ sessionId: session.id }),
    repository.listEvidenceForView({ sessionId: session.id }),
  ]);
  return {
    kind: "CURRENT",
    sessionId: session.id,
    state: session.state,
    version: session.version,
    audience,
    source: audience === "CONTENT_REVIEWER" ? contentSource(source.reviewDto) : deliverySource(source.snapshot),
    revisions: revisions.map(projectRevision),
    evidence: evidence.map(projectEvidence),
  };
}

export { readCanonicalListeningReviewSource } from "@/lib/listening-review/snapshot";
