import { describe, expect, it } from "vitest";

import { DELIVERY_REQUIREMENTS, REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import {
  assertSessionTransition,
  evaluateSessionReadiness,
  ListeningReviewStateError,
  projectPublicReviewRegistry,
  selectEffectiveDeliveryChecks,
  selectEffectiveQuestionReviews,
  serializePublicReviewRegistry,
} from "@/lib/listening-review/state";
import type { CanonicalListeningSnapshot, ReviewSessionState } from "@/lib/listening-review/types";

type MutableSnapshot = Omit<CanonicalListeningSnapshot, "questions"> & {
  questions: CanonicalListeningSnapshot["questions"][number][];
};

const CONTENT_CHECKLIST = {
  LINGUISTICALLY_CORRECT: true,
  ANSWER_UNIQUELY_DEFENSIBLE: true,
  DISTRACTORS_OR_VARIANTS_BOUNDED: true,
  EXPLANATION_SUPPORTED_BY_AUDIO: true,
  DIFFICULTY_AND_NATURALNESS_REVIEWED: true,
} as const;

const DELIVERY_CHECKLIST = {
  USER_INITIATED_NO_AUTOPLAY: true,
  PLAYER_LABEL_ANNOUNCED: true,
  KEYBOARD_OR_TOUCH_OPERABLE: true,
  ANSWER_CONTROLS_AVAILABLE_WHEN_READY: true,
  RUNTIME_FAILURE_FAILS_CLOSED: true,
  TRANSCRIPT_HIDDEN_DURING_ATTEMPT: true,
  POST_SUBMISSION_TRANSCRIPT_BOUNDED: true,
  NO_PRIVATE_DISCLOSURE: true,
} as const;

function createSnapshot(): CanonicalListeningSnapshot {
  return {
    contractVersion: 1,
    packId: "phase2-listening-pilot-001",
    gitCommitSha: "a".repeat(40),
    packHash: "b".repeat(64),
    questions: Array.from({ length: 8 }, (_, index) => ({
      questionId: `phase2-listening-pilot-001:question-${index + 1}`,
      problemSlug: index < 4 ? "conversation-strategies" : "living-science-exhibit",
      orderIndex: index,
      type: index < 4 ? "LISTENING_MCQ" : "LISTENING_SHORT_ANSWER",
      assetRef: index < 4 ? "phase2-listening-pilot-001:voa-asset-01" : "phase2-listening-pilot-001:voa-asset-02",
      questionHash: `${index}`.repeat(64),
    })),
  };
}

function createQuestionRevisions(snapshot: CanonicalListeningSnapshot) {
  return snapshot.questions.map((question) => ({
    questionId: question.questionId,
    questionHash: question.questionHash,
    revision: 1,
    role: "CONTENT_REVIEWER" as const,
    reviewerUserId: "content-user",
    reviewerCode: "R-CONTENT",
    result: "PASS" as const,
    checklist: { ...CONTENT_CHECKLIST },
    note: null,
    verifiedEvidenceCount: 1,
    submittedAt: "2026-08-22T00:00:00.000Z",
  }));
}

function createDeliveryRevisions() {
  return REPRESENTATIVE_DELIVERY_CELLS.slice(0, 4).map((cell) => ({
    ...cell,
    result: "PASS" as const,
    stale: false,
    revision: 1,
    role: "DELIVERY_REVIEWER" as const,
    reviewerUserId: "delivery-user",
    reviewerCode: "R-DELIVERY",
    checklist: { ...DELIVERY_CHECKLIST },
    note: null,
    verifiedEvidenceCount: 1,
    submittedAt: "2026-08-22T00:00:00.000Z",
  }));
}

function createSession(
  state: ReviewSessionState = "IN_REVIEW",
  overrides: Record<string, unknown> = {},
) {
  const snapshot = createSnapshot();
  return {
    state,
    version: 4,
    snapshot,
    assignedContentReviewerUserId: "content-user",
    assignedContentReviewerCode: "R-CONTENT",
    assignedDeliveryReviewerUserId: "delivery-user",
    assignedDeliveryReviewerCode: "R-DELIVERY",
    questionReviewRevisions: createQuestionRevisions(snapshot),
    deliveryCheckRevisions: createDeliveryRevisions(),
    finalizedAt: "2026-08-22T01:00:00.000Z",
    ...overrides,
  };
}

function readiness(session = createSession(), currentSnapshot = structuredClone(session.snapshot)) {
  return evaluateSessionReadiness({ session, currentSnapshot });
}

function transition(
  session = createSession(),
  to: ReviewSessionState = "READY_FOR_SIGN_OFF",
  currentSnapshot = structuredClone(session.snapshot),
  expectedVersion = session.version,
  voidAuthorized = false,
) {
  return assertSessionTransition({ session, to, currentSnapshot, expectedVersion, voidAuthorized });
}

describe("Listening review effective revision policy", () => {
  it("keeps the newest current question revision and ignores a later stale hash", () => {
    const snapshot = createSnapshot();
    const passRevision1 = createQuestionRevisions(snapshot)[0];
    const needsChangesRevision2 = {
      ...passRevision1,
      revision: 2,
      result: "NEEDS_CHANGES" as const,
      checklist: { LINGUISTICALLY_CORRECT: false },
      note: "Cần kiểm tra lại bản chép lời.",
    };
    const stalePassRevision3 = {
      ...passRevision1,
      revision: 3,
      questionHash: "stale-question-hash",
    };

    expect(selectEffectiveQuestionReviews({
      snapshot,
      revisions: [passRevision1, needsChangesRevision2, stalePassRevision3],
    })).toEqual(new Map([[passRevision1.questionId, needsChangesRevision2]]));
  });

  it.each([
    ["duplicate revision number", (revision: ReturnType<typeof createQuestionRevisions>[number]) => [revision, { ...revision }]],
    ["revision gap below one", (revision: ReturnType<typeof createQuestionRevisions>[number]) => [{ ...revision, revision: 2 }]],
    ["wrong role", (revision: ReturnType<typeof createQuestionRevisions>[number]) => [{ ...revision, role: "DELIVERY_REVIEWER" }]],
    ["missing question id", (revision: ReturnType<typeof createQuestionRevisions>[number]) => [{ ...revision, questionId: "" }]],
  ])("fails closed for a %s", (_, makeRevisions) => {
    const snapshot = createSnapshot();
    const revision = createQuestionRevisions(snapshot)[0];

    expect(selectEffectiveQuestionReviews({ snapshot, revisions: makeRevisions(revision) })).toEqual(new Map());
  });

  it("keeps only the newest valid delivery revision for each catalog cell", () => {
    const passRevision1 = createDeliveryRevisions()[0];
    const staleRevision2 = { ...passRevision1, revision: 2, stale: true };

    expect(selectEffectiveDeliveryChecks({ revisions: [passRevision1, staleRevision2] }))
      .toEqual(new Map([[passRevision1.cellKey, staleRevision2]]));
  });
});

describe("Listening review readiness and transitions", () => {
  it("accepts only an exact current snapshot", () => {
    expect(readiness()).toEqual({ ok: true });
  });

  it.each([
    ["seven questions", (snapshot: MutableSnapshot) => { snapshot.questions = snapshot.questions.slice(0, 7); }],
    ["nine questions", (snapshot: MutableSnapshot) => { snapshot.questions = [...snapshot.questions, { ...snapshot.questions[7], questionId: "phase2-listening-pilot-001:question-9", questionHash: "9".repeat(64) }]; }],
    ["a duplicate question id", (snapshot: MutableSnapshot) => { snapshot.questions = snapshot.questions.map((question, index) => index === 1 ? { ...question, questionId: snapshot.questions[0].questionId } : question); }],
    ["a missing question id", (snapshot: MutableSnapshot) => { snapshot.questions = snapshot.questions.map((question, index) => index === 1 ? { ...question, questionId: "" } : question); }],
    ["reordered questions", (snapshot: MutableSnapshot) => { [snapshot.questions[0], snapshot.questions[1]] = [snapshot.questions[1], snapshot.questions[0]]; }],
    ["a pack id mismatch", (snapshot: MutableSnapshot) => { (snapshot as { packId: string }).packId = "different-pack"; }],
    ["a pack hash mismatch", (snapshot: MutableSnapshot) => { snapshot.packHash = "c".repeat(64); }],
    ["a Git SHA mismatch", (snapshot: MutableSnapshot) => { snapshot.gitCommitSha = "d".repeat(40); }],
    ["an ordered id mismatch", (snapshot: MutableSnapshot) => { snapshot.questions = snapshot.questions.map((question, index) => index === 2 ? { ...question, questionId: "phase2-listening-pilot-001:changed-question" } : question); }],
    ["an ordered question-hash mismatch", (snapshot: MutableSnapshot) => { snapshot.questions = snapshot.questions.map((question, index) => index === 2 ? { ...question, questionHash: "e".repeat(64) } : question); }],
  ])("returns SNAPSHOT_STALE for %s", (_, mutate) => {
    const session = createSession();
    const currentSnapshot = structuredClone(session.snapshot) as MutableSnapshot;
    mutate(currentSnapshot);

    expect(readiness(session, currentSnapshot)).toEqual({ ok: false, code: "SNAPSHOT_STALE" });
  });

  it("allows DRAFT to enter review only with current distinct reviewers", () => {
    const session = createSession("DRAFT");

    expect(transition(session, "IN_REVIEW")).toEqual({ ok: true, nextState: "IN_REVIEW" });
    expect(transition(createSession("DRAFT", { assignedDeliveryReviewerUserId: "content-user" }), "IN_REVIEW"))
      .toEqual({ ok: false, code: "REVIEWERS_NOT_DISTINCT" });
    expect(transition(session, "IN_REVIEW", { ...session.snapshot, packHash: "c".repeat(64) }))
      .toEqual({ ok: false, code: "SNAPSHOT_STALE" });
  });

  it("allows the two sign-off transitions after the same complete readiness checks", () => {
    expect(transition(createSession("IN_REVIEW"), "READY_FOR_SIGN_OFF"))
      .toEqual({ ok: true, nextState: "READY_FOR_SIGN_OFF" });
    expect(transition(createSession("READY_FOR_SIGN_OFF"), "FINALIZED"))
      .toEqual({ ok: true, nextState: "FINALIZED" });
  });

  it.each([
    ["an unassigned content identity", "IN_REVIEW", "READY_FOR_SIGN_OFF", {
      questionReviewRevisions: createQuestionRevisions(createSnapshot()).map((revision, index) => index === 0 ? { ...revision, reviewerUserId: "unassigned-content-user" } : revision),
    }, "CONTENT_REVIEW_INCOMPLETE"],
    ["a mixed content reviewer code", "IN_REVIEW", "READY_FOR_SIGN_OFF", {
      questionReviewRevisions: createQuestionRevisions(createSnapshot()).map((revision, index) => index === 0 ? { ...revision, reviewerCode: "R-OTHER-CONTENT" } : revision),
    }, "CONTENT_REVIEW_INCOMPLETE"],
    ["an unassigned delivery identity", "READY_FOR_SIGN_OFF", "FINALIZED", {
      deliveryCheckRevisions: createDeliveryRevisions().map((revision, index) => index === 0 ? { ...revision, reviewerUserId: "unassigned-delivery-user" } : revision),
    }, "DELIVERY_COVERAGE_INCOMPLETE"],
    ["a mixed delivery reviewer code", "READY_FOR_SIGN_OFF", "FINALIZED", {
      deliveryCheckRevisions: createDeliveryRevisions().map((revision, index) => index === 0 ? { ...revision, reviewerCode: "R-OTHER-DELIVERY" } : revision),
    }, "DELIVERY_COVERAGE_INCOMPLETE"],
  ] as const)("rejects %s during %s to %s", (_, from, to, overrides, code) => {
    expect(transition(createSession(from, overrides), to))
      .toEqual({ ok: false, code });
  });

  it("rejects cross-role reviewer overlap and only accepts the two assigned reviewer identities", () => {
    const exactSession = createSession("IN_REVIEW");
    const crossRoleSession = createSession("IN_REVIEW", {
      questionReviewRevisions: createQuestionRevisions(createSnapshot()).map((revision, index) => index === 0 ? {
        ...revision,
        reviewerUserId: "delivery-user",
        reviewerCode: "R-DELIVERY",
      } : revision),
    });

    expect(readiness(exactSession)).toEqual({ ok: true });
    expect(transition(crossRoleSession, "READY_FOR_SIGN_OFF"))
      .toEqual({ ok: false, code: "REVIEWERS_NOT_DISTINCT" });
  });

  it.each([
    ["a missing content reviewer code", { assignedContentReviewerCode: "" }],
    ["a missing delivery reviewer identity", { assignedDeliveryReviewerUserId: "" }],
  ])("fails closed for %s", (_, overrides) => {
    expect(readiness(createSession("IN_REVIEW", overrides)))
      .toEqual({ ok: false, code: "REVIEWERS_NOT_DISTINCT" });
  });

  it.each(["DRAFT", "IN_REVIEW", "READY_FOR_SIGN_OFF"] as const)("allows %s to become VOID only through an authorized service call", (state) => {
    expect(transition(createSession(state), "VOID", undefined, 4, true)).toEqual({ ok: true, nextState: "VOID" });
    expect(transition(createSession(state), "VOID")).toEqual({ ok: false, code: "STATE_TRANSITION_DENIED" });
  });

  it.each(["FINALIZED", "VOID"] as const)("rejects transitions out of terminal state %s", (state) => {
    expect(transition(createSession(state), "VOID", undefined, 4, true))
      .toEqual({ ok: false, code: "STATE_TRANSITION_DENIED" });
  });

  it.each([
    ["overlapping reviewer assignments", createSession("IN_REVIEW", { assignedDeliveryReviewerUserId: "content-user" }), "REVIEWERS_NOT_DISTINCT"],
    ["missing verified evidence", createSession("IN_REVIEW", { questionReviewRevisions: createQuestionRevisions(createSnapshot()).map((revision, index) => index === 0 ? { ...revision, verifiedEvidenceCount: 0 } : revision) }), "REQUIRED_EVIDENCE_MISSING"],
    ["a content NEEDS_CHANGES result", createSession("IN_REVIEW", { questionReviewRevisions: createQuestionRevisions(createSnapshot()).map((revision, index) => index === 0 ? { ...revision, result: "NEEDS_CHANGES" as const, checklist: { LINGUISTICALLY_CORRECT: false } } : revision) }), "CONTENT_REVIEW_INCOMPLETE"],
    ["a delivery BLOCKED result", createSession("IN_REVIEW", { deliveryCheckRevisions: createDeliveryRevisions().map((revision, index) => index === 0 ? { ...revision, result: "BLOCKED" as const, checklist: { USER_INITIATED_NO_AUTOPLAY: false } } : revision) }), "DELIVERY_COVERAGE_INCOMPLETE"],
    ["incomplete delivery coverage", createSession("IN_REVIEW", { deliveryCheckRevisions: createDeliveryRevisions().slice(0, 3) }), "DELIVERY_COVERAGE_INCOMPLETE"],
  ])("denies sign-off for %s with %s", (_, session, code) => {
    expect(transition(session as ReturnType<typeof createSession>, "READY_FOR_SIGN_OFF"))
      .toEqual({ ok: false, code });
  });

  it("denies a stale expected version without revealing session data", () => {
    expect(transition(createSession("IN_REVIEW"), "READY_FOR_SIGN_OFF", undefined, 3))
      .toEqual({ ok: false, code: "VERSION_CONFLICT" });
  });
});

describe("public Listening review registry", () => {
  it.each([
    ["an unassigned reviewer identity", (revision: ReturnType<typeof createQuestionRevisions>[number]) => ({
      ...revision,
      reviewerUserId: "unassigned-content-user",
    })],
    ["a mixed reviewer code", (revision: ReturnType<typeof createQuestionRevisions>[number]) => ({
      ...revision,
      reviewerCode: "R-OTHER-CONTENT",
    })],
  ])("rejects %s before projection", (_, mutateRevision) => {
    const session = createSession("FINALIZED", {
      questionReviewRevisions: createQuestionRevisions(createSnapshot()).map((revision, index) => index === 0 ? mutateRevision(revision) : revision),
    });

    let projectionError: unknown;
    try {
      projectPublicReviewRegistry({ session, currentSnapshot: structuredClone(session.snapshot) });
    } catch (error) {
      projectionError = error;
    }

    expect(projectionError).toBeInstanceOf(ListeningReviewStateError);
    expect(projectionError).toMatchObject({ code: "CONTENT_REVIEW_INCOMPLETE" });
  });

  it("is deterministic and excludes all private review and delivery data", () => {
    const session = createSession("FINALIZED");
    const sentinels = [
      "private-user-id-9e3b5c", "private-real-name-a4d12f", "private-note-71c903",
      "private-transcript-2d77b1", "private-answer-ff92a1", "private-explanation-1c8e44",
      "private-object-path-d14c0a", "private-provider-url-abe764", "private-retention-89d433",
    ];
    const privateSession = {
      ...session,
      assignedContentReviewerUserId: sentinels[0],
      questionReviewRevisions: session.questionReviewRevisions.map((revision, index) => ({
        ...revision,
        reviewerUserId: sentinels[0],
        ...(index === 0 ? {
          realName: sentinels[1],
          note: sentinels[2],
          transcript: sentinels[3],
          answer: sentinels[4],
          explanation: sentinels[5],
          objectPathname: sentinels[6],
          retentionStatus: sentinels[8],
        } : {}),
      })),
      deliveryCheckRevisions: session.deliveryCheckRevisions.map((revision, index) => index === 0 ? {
        ...revision,
        providerUrl: sentinels[7],
        retentionPolicy: sentinels[8],
      } : revision),
    };

    const registry = projectPublicReviewRegistry({ session: privateSession, currentSnapshot: structuredClone(session.snapshot) });
    const reversedRegistry = projectPublicReviewRegistry({
      session: {
        ...privateSession,
        questionReviewRevisions: [...privateSession.questionReviewRevisions].reverse(),
        deliveryCheckRevisions: [...privateSession.deliveryCheckRevisions].reverse(),
      },
      currentSnapshot: structuredClone(session.snapshot),
    });
    const serialized = serializePublicReviewRegistry(registry);

    expect(registry).toEqual({
      schemaVersion: 1,
      packId: "phase2-listening-pilot-001",
      gitCommitSha: session.snapshot.gitCommitSha,
      packHash: session.snapshot.packHash,
      finalizedAt: session.finalizedAt,
      reviewers: [
        { code: "R-CONTENT", role: "CONTENT_REVIEWER" },
        { code: "R-DELIVERY", role: "DELIVERY_REVIEWER" },
      ],
      questionReviews: session.snapshot.questions.map((question) => ({
        questionId: question.questionId,
        questionHash: question.questionHash,
        result: "PASS",
        submittedAt: "2026-08-22T00:00:00.000Z",
      })),
      deliveryCoverage: DELIVERY_REQUIREMENTS.map((requirement) => ({ requirement, result: "PASS" })),
    });
    expect(serializePublicReviewRegistry(reversedRegistry)).toBe(serialized);
    for (const sentinel of sentinels) expect(serialized).not.toContain(sentinel);
    expect(serialized.endsWith("\n")).toBe(true);
  });
});
