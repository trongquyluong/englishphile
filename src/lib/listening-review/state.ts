import { validateCompletedChecklist } from "@/lib/listening-review/checklists";
import {
  DELIVERY_REQUIREMENTS,
  evaluateDeliveryCoverage,
  REPRESENTATIVE_DELIVERY_CELLS,
} from "@/lib/listening-review/coverage";
import { stableCanonicalJson } from "@/lib/listening-review/snapshot";
import type {
  DeliveryCheckRevision,
  EffectiveDeliveryCheck,
  ListeningReviewPolicyError,
  PublicListeningReviewRegistry,
  QuestionReviewRevision,
  ReviewResult,
  ReviewSessionState,
} from "@/lib/listening-review/types";

const PACK_ID = "phase2-listening-pilot-001" as const;
const REVIEW_RESULTS = new Set<ReviewResult>(["PASS", "NEEDS_CHANGES", "BLOCKED"]);
const SESSION_STATES = new Set<ReviewSessionState>(["DRAFT", "IN_REVIEW", "READY_FOR_SIGN_OFF", "FINALIZED", "VOID"]);
const SHA_1 = /^[a-f0-9]{40}$/i;
const SHA_256 = /^[a-f0-9]{64}$/i;

type SnapshotQuestion = Readonly<{ questionId: string; questionHash: string }>;
type SnapshotSignature = Readonly<{
  packId: typeof PACK_ID;
  gitCommitSha: string;
  packHash: string;
  questions: readonly SnapshotQuestion[];
}>;

type SessionValues = Readonly<{
  state: ReviewSessionState;
  version: number;
  snapshot: unknown;
  assignedContentReviewerUserId: string | null;
  assignedContentReviewerCode: string | null;
  assignedDeliveryReviewerUserId: string | null;
  assignedDeliveryReviewerCode: string | null;
  questionReviewRevisions: readonly unknown[];
  deliveryCheckRevisions: readonly unknown[];
  finalizedAt: string | null;
}>;

export type SessionReadinessResult =
  | { ok: true }
  | { ok: false; code: Exclude<ListeningReviewPolicyError, "STATE_TRANSITION_DENIED" | "VERSION_CONFLICT"> };

export type SessionTransitionResult =
  | { ok: true; nextState: ReviewSessionState }
  | { ok: false; code: ListeningReviewPolicyError };

export class ListeningReviewStateError extends Error {
  readonly code: ListeningReviewPolicyError;

  constructor(code: ListeningReviewPolicyError) {
    super(code);
    this.name = "ListeningReviewStateError";
    this.code = code;
  }
}

function failure<T extends ListeningReviewPolicyError>(code: T): { ok: false; code: T } {
  return { ok: false, code };
}

function asPlainRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null ? value as Record<string, unknown> : null;
}

function readDataProperty(record: Record<string, unknown>, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  return descriptor && "value" in descriptor ? descriptor.value : undefined;
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = readDataProperty(record, key);
  return typeof value === "string" && value.length > 0 ? value : null;
}

function readArray(value: unknown): readonly unknown[] | null {
  if (!Array.isArray(value)) return null;
  const values: unknown[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (!descriptor || !("value" in descriptor)) return null;
    values.push(descriptor.value);
  }
  return values;
}

function readSnapshot(value: unknown): SnapshotSignature | null {
  const record = asPlainRecord(value);
  if (!record || readDataProperty(record, "contractVersion") !== 1) return null;

  const packId = readString(record, "packId");
  const gitCommitSha = readString(record, "gitCommitSha");
  const packHash = readString(record, "packHash");
  const questionValues = readArray(readDataProperty(record, "questions"));
  if (packId !== PACK_ID || !gitCommitSha || !SHA_1.test(gitCommitSha) || !packHash || !SHA_256.test(packHash) || !questionValues || questionValues.length !== 8) {
    return null;
  }

  const questionIds = new Set<string>();
  const questionHashes = new Set<string>();
  const questions: SnapshotQuestion[] = [];
  for (const value of questionValues) {
    const question = asPlainRecord(value);
    if (!question) return null;
    const questionId = readString(question, "questionId");
    const questionHash = readString(question, "questionHash");
    if (!questionId || !questionHash || !SHA_256.test(questionHash) || questionIds.has(questionId) || questionHashes.has(questionHash)) return null;
    questionIds.add(questionId);
    questionHashes.add(questionHash);
    questions.push({ questionId, questionHash });
  }

  return { packId: PACK_ID, gitCommitSha, packHash, questions };
}

function snapshotsMatch(left: SnapshotSignature, right: SnapshotSignature): boolean {
  if (left.packId !== right.packId || left.packHash !== right.packHash || left.gitCommitSha !== right.gitCommitSha) return false;
  return left.questions.length === right.questions.length && left.questions.every((question, index) => {
    const candidate = right.questions[index];
    return question.questionId === candidate?.questionId && question.questionHash === candidate.questionHash;
  });
}

function readSession(value: unknown): SessionValues | null {
  const record = asPlainRecord(value);
  if (!record) return null;
  const state = readDataProperty(record, "state");
  const version = readDataProperty(record, "version");
  const assignedContentReviewerUserId = readString(record, "assignedContentReviewerUserId");
  const assignedContentReviewerCode = readString(record, "assignedContentReviewerCode");
  const assignedDeliveryReviewerUserId = readString(record, "assignedDeliveryReviewerUserId");
  const assignedDeliveryReviewerCode = readString(record, "assignedDeliveryReviewerCode");
  const questionReviewRevisions = readArray(readDataProperty(record, "questionReviewRevisions"));
  const deliveryCheckRevisions = readArray(readDataProperty(record, "deliveryCheckRevisions"));
  const finalizedAt = readDataProperty(record, "finalizedAt");
  if (!SESSION_STATES.has(state as ReviewSessionState)
    || !Number.isInteger(version) || (version as number) < 0
    || !questionReviewRevisions || !deliveryCheckRevisions
    || (finalizedAt !== null && (typeof finalizedAt !== "string" || finalizedAt.length === 0))) {
    return null;
  }

  return {
    state: state as ReviewSessionState,
    version: version as number,
    snapshot: readDataProperty(record, "snapshot"),
    assignedContentReviewerUserId,
    assignedContentReviewerCode,
    assignedDeliveryReviewerUserId,
    assignedDeliveryReviewerCode,
    questionReviewRevisions,
    deliveryCheckRevisions,
    finalizedAt: finalizedAt as string | null,
  };
}

function readRevisionBase(record: Record<string, unknown>, role: "CONTENT_REVIEWER" | "DELIVERY_REVIEWER") {
  const revision = readDataProperty(record, "revision");
  const reviewerUserId = readString(record, "reviewerUserId");
  const reviewerCode = readString(record, "reviewerCode");
  const result = readDataProperty(record, "result");
  const note = readDataProperty(record, "note");
  const verifiedEvidenceCount = readDataProperty(record, "verifiedEvidenceCount");
  const submittedAt = readString(record, "submittedAt");
  if (readDataProperty(record, "role") !== role
    || !Number.isInteger(revision) || (revision as number) < 1
    || !reviewerUserId || !reviewerCode || !REVIEW_RESULTS.has(result as ReviewResult)
    || (note !== null && typeof note !== "string")
    || !Number.isInteger(verifiedEvidenceCount) || (verifiedEvidenceCount as number) < 0
    || !submittedAt) {
    return null;
  }
  return {
    revision: revision as number,
    reviewerUserId,
    reviewerCode,
    result: result as ReviewResult,
    note: note as string | null,
    verifiedEvidenceCount: verifiedEvidenceCount as number,
    submittedAt,
  };
}

function readQuestionRevision(value: unknown): QuestionReviewRevision | null {
  const record = asPlainRecord(value);
  if (!record) return null;
  const questionId = readString(record, "questionId");
  const questionHash = readString(record, "questionHash");
  const base = readRevisionBase(record, "CONTENT_REVIEWER");
  const checklist = readDataProperty(record, "checklist");
  if (!questionId || !questionHash || !base) return null;
  const checklistValidation = validateCompletedChecklist("CONTENT", { result: base.result, checklist });
  if (!checklistValidation.ok) return null;
  return {
    questionId,
    questionHash,
    role: "CONTENT_REVIEWER",
    ...base,
    checklist: checklistValidation.checklist,
  };
}

function readDeliveryRevision(value: unknown): DeliveryCheckRevision | null {
  const record = asPlainRecord(value);
  if (!record) return null;
  const cellKey = readString(record, "cellKey");
  const catalogCell = cellKey ? REPRESENTATIVE_DELIVERY_CELLS.find((cell) => cell.cellKey === cellKey) : undefined;
  const base = readRevisionBase(record, "DELIVERY_REVIEWER");
  const checklist = readDataProperty(record, "checklist");
  if (!catalogCell || !base || typeof readDataProperty(record, "stale") !== "boolean") return null;
  const tupleKeys = ["assetId", "questionType", "flow", "browser", "operatingSystem", "deviceClass", "environment", "assistiveTechnology"] as const;
  if (tupleKeys.some((key) => readDataProperty(record, key) !== catalogCell[key])) return null;
  const checklistValidation = validateCompletedChecklist("DELIVERY", { result: base.result, checklist });
  if (!checklistValidation.ok) return null;
  return {
    ...catalogCell,
    ...base,
    stale: readDataProperty(record, "stale") as boolean,
    role: "DELIVERY_REVIEWER",
    checklist: checklistValidation.checklist,
  };
}

function possibleQuestionId(value: unknown): string | null {
  const record = asPlainRecord(value);
  return record ? readString(record, "questionId") : null;
}

function possibleCellKey(value: unknown): string | null {
  const record = asPlainRecord(value);
  return record ? readString(record, "cellKey") : null;
}

function revisionsAreContinuous(revisions: readonly { revision: number }[]): boolean {
  return revisions.every((revision, index) => revision.revision === index + 1);
}

export function selectEffectiveQuestionReviews(input: { snapshot: unknown; revisions: readonly unknown[] }): Map<string, QuestionReviewRevision> {
  const snapshot = readSnapshot(input.snapshot);
  if (!snapshot) return new Map();

  const expectedHashes = new Map(snapshot.questions.map((question) => [question.questionId, question.questionHash]));
  const invalidIds = new Set<string>();
  const grouped = new Map<string, QuestionReviewRevision[]>();
  const revisions = readArray(input.revisions) ?? [];
  for (const value of revisions) {
    const questionId = possibleQuestionId(value);
    if (!questionId || !expectedHashes.has(questionId)) continue;
    const revision = readQuestionRevision(value);
    if (!revision) {
      invalidIds.add(questionId);
      continue;
    }
    const group = grouped.get(questionId) ?? [];
    group.push(revision);
    grouped.set(questionId, group);
  }

  const selected = new Map<string, QuestionReviewRevision>();
  for (const question of snapshot.questions) {
    const revisionsForQuestion = grouped.get(question.questionId);
    if (!revisionsForQuestion || invalidIds.has(question.questionId)) continue;
    const ordered = [...revisionsForQuestion].sort((left, right) => left.revision - right.revision);
    if (!revisionsAreContinuous(ordered)) continue;
    const current = ordered.filter((revision) => revision.questionHash === question.questionHash).at(-1);
    if (current) selected.set(question.questionId, current);
  }
  return selected;
}

export function selectEffectiveDeliveryChecks(input: { revisions: readonly unknown[] }): Map<string, DeliveryCheckRevision> {
  const catalogKeys = new Set(REPRESENTATIVE_DELIVERY_CELLS.map((cell) => cell.cellKey));
  const invalidKeys = new Set<string>();
  const grouped = new Map<string, DeliveryCheckRevision[]>();
  const revisions = readArray(input.revisions) ?? [];
  for (const value of revisions) {
    const cellKey = possibleCellKey(value);
    if (!cellKey || !catalogKeys.has(cellKey)) continue;
    const revision = readDeliveryRevision(value);
    if (!revision) {
      invalidKeys.add(cellKey);
      continue;
    }
    const group = grouped.get(cellKey) ?? [];
    group.push(revision);
    grouped.set(cellKey, group);
  }

  const selected = new Map<string, DeliveryCheckRevision>();
  for (const cell of REPRESENTATIVE_DELIVERY_CELLS) {
    const revisionsForCell = grouped.get(cell.cellKey);
    if (!revisionsForCell || invalidKeys.has(cell.cellKey)) continue;
    const ordered = [...revisionsForCell].sort((left, right) => left.revision - right.revision);
    if (!revisionsAreContinuous(ordered)) continue;
    selected.set(cell.cellKey, ordered.at(-1)!);
  }
  return selected;
}

function currentSnapshotFor(session: SessionValues, currentSnapshot: unknown): { stored: SnapshotSignature; current: SnapshotSignature } | null {
  const stored = readSnapshot(session.snapshot);
  const current = readSnapshot(currentSnapshot);
  return stored && current && snapshotsMatch(stored, current) ? { stored, current } : null;
}

function reviewersAreDistinct(session: SessionValues): boolean {
  return Boolean(
    session.assignedContentReviewerUserId
    && session.assignedContentReviewerCode
    && session.assignedDeliveryReviewerUserId
    && session.assignedDeliveryReviewerCode
    && session.assignedContentReviewerUserId !== session.assignedDeliveryReviewerUserId
    && session.assignedContentReviewerCode !== session.assignedDeliveryReviewerCode,
  );
}

function reviewMatchesAssignment(
  review: { reviewerUserId: string; reviewerCode: string },
  reviewerUserId: string | null,
  reviewerCode: string | null,
): boolean {
  return review.reviewerUserId === reviewerUserId && review.reviewerCode === reviewerCode;
}

function reviewOverlapsOtherRole(
  review: { reviewerUserId: string; reviewerCode: string },
  reviewerUserId: string | null,
  reviewerCode: string | null,
): boolean {
  return review.reviewerUserId === reviewerUserId || review.reviewerCode === reviewerCode;
}

function evaluateReadiness(session: SessionValues, currentSnapshot: unknown): SessionReadinessResult {
  const snapshots = currentSnapshotFor(session, currentSnapshot);
  if (!snapshots) return failure("SNAPSHOT_STALE");
  if (!reviewersAreDistinct(session)) return failure("REVIEWERS_NOT_DISTINCT");

  const questionReviews = selectEffectiveQuestionReviews({ snapshot: session.snapshot, revisions: session.questionReviewRevisions });
  const contentReviews = snapshots.stored.questions.map((question) => questionReviews.get(question.questionId)).filter((review): review is QuestionReviewRevision => Boolean(review));
  if (contentReviews.length !== 8 || contentReviews.some((review) => review.result !== "PASS")) {
    return failure("CONTENT_REVIEW_INCOMPLETE");
  }

  const deliveryChecks = selectEffectiveDeliveryChecks({ revisions: session.deliveryCheckRevisions });
  const deliveryReviews = [...deliveryChecks.values()];
  if (deliveryReviews.some((review) => review.result !== "PASS")) {
    return failure("DELIVERY_COVERAGE_INCOMPLETE");
  }
  if (contentReviews.some((review) => reviewOverlapsOtherRole(
    review,
    session.assignedDeliveryReviewerUserId,
    session.assignedDeliveryReviewerCode,
  )) || deliveryReviews.some((review) => reviewOverlapsOtherRole(
    review,
    session.assignedContentReviewerUserId,
    session.assignedContentReviewerCode,
  ))) {
    return failure("REVIEWERS_NOT_DISTINCT");
  }
  if (contentReviews.some((review) => !reviewMatchesAssignment(
    review,
    session.assignedContentReviewerUserId,
    session.assignedContentReviewerCode,
  ))) return failure("CONTENT_REVIEW_INCOMPLETE");
  if (deliveryReviews.some((review) => !reviewMatchesAssignment(
    review,
    session.assignedDeliveryReviewerUserId,
    session.assignedDeliveryReviewerCode,
  ))) return failure("DELIVERY_COVERAGE_INCOMPLETE");
  if ([...contentReviews, ...deliveryReviews].some((review) => review.verifiedEvidenceCount < 1)) {
    return failure("REQUIRED_EVIDENCE_MISSING");
  }

  try {
    const coverage = evaluateDeliveryCoverage(deliveryReviews as readonly EffectiveDeliveryCheck[]);
    if (!coverage.complete) return failure("DELIVERY_COVERAGE_INCOMPLETE");
  } catch {
    return failure("DELIVERY_COVERAGE_INCOMPLETE");
  }
  return { ok: true };
}

export function evaluateSessionReadiness(input: { session: unknown; currentSnapshot: unknown }): SessionReadinessResult {
  const session = readSession(input.session);
  return session ? evaluateReadiness(session, input.currentSnapshot) : failure("SNAPSHOT_STALE");
}

export function assertSessionTransition(input: {
  session: unknown;
  to: unknown;
  currentSnapshot: unknown;
  expectedVersion: unknown;
  voidAuthorized?: unknown;
}): SessionTransitionResult {
  const session = readSession(input.session);
  if (!session || !SESSION_STATES.has(input.to as ReviewSessionState)) return failure("STATE_TRANSITION_DENIED");
  if (input.expectedVersion !== session.version) return failure("VERSION_CONFLICT");
  if (!currentSnapshotFor(session, input.currentSnapshot)) return failure("SNAPSHOT_STALE");
  if (session.state === "FINALIZED" || session.state === "VOID") return failure("STATE_TRANSITION_DENIED");

  const to = input.to as ReviewSessionState;
  if (to === "VOID") return input.voidAuthorized === true ? { ok: true, nextState: "VOID" } : failure("STATE_TRANSITION_DENIED");
  if (session.state === "DRAFT" && to === "IN_REVIEW") {
    return reviewersAreDistinct(session) ? { ok: true, nextState: "IN_REVIEW" } : failure("REVIEWERS_NOT_DISTINCT");
  }
  if ((session.state !== "IN_REVIEW" || to !== "READY_FOR_SIGN_OFF")
    && (session.state !== "READY_FOR_SIGN_OFF" || to !== "FINALIZED")) {
    return failure("STATE_TRANSITION_DENIED");
  }
  const readiness = evaluateReadiness(session, input.currentSnapshot);
  return readiness.ok ? { ok: true, nextState: to } : readiness;
}

export function projectPublicReviewRegistry(input: { session: unknown; currentSnapshot: unknown }): PublicListeningReviewRegistry {
  const session = readSession(input.session);
  if (!session || session.state !== "FINALIZED" || !session.finalizedAt) throw new ListeningReviewStateError("STATE_TRANSITION_DENIED");
  const readiness = evaluateReadiness(session, input.currentSnapshot);
  if (!readiness.ok) throw new ListeningReviewStateError(readiness.code);
  const snapshots = currentSnapshotFor(session, input.currentSnapshot);
  if (!snapshots) throw new ListeningReviewStateError("SNAPSHOT_STALE");

  const questionReviews = selectEffectiveQuestionReviews({ snapshot: session.snapshot, revisions: session.questionReviewRevisions });
  const contentReviewerCode = session.assignedContentReviewerCode;
  const deliveryReviewerCode = session.assignedDeliveryReviewerCode;
  if (!contentReviewerCode || !deliveryReviewerCode) throw new ListeningReviewStateError("STATE_TRANSITION_DENIED");

  const registry: PublicListeningReviewRegistry = {
    schemaVersion: 1,
    packId: PACK_ID,
    gitCommitSha: snapshots.stored.gitCommitSha,
    packHash: snapshots.stored.packHash,
    finalizedAt: session.finalizedAt,
    reviewers: [
      { code: contentReviewerCode, role: "CONTENT_REVIEWER" },
      { code: deliveryReviewerCode, role: "DELIVERY_REVIEWER" },
    ],
    questionReviews: snapshots.stored.questions.map((question) => {
      const review = questionReviews.get(question.questionId)!;
      return { questionId: question.questionId, questionHash: question.questionHash, result: "PASS", submittedAt: review.submittedAt };
    }),
    deliveryCoverage: DELIVERY_REQUIREMENTS.map((requirement) => ({ requirement, result: "PASS" })),
  };
  return registry;
}

export function serializePublicReviewRegistry(registry: PublicListeningReviewRegistry): string {
  return `${stableCanonicalJson(registry)}\n`;
}
