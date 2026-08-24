import { describe, expect, it } from "vitest";

import {
  parseAssignmentInput,
  parseCreateSessionInput,
  parseDeliveryCheckInput,
  parseQuestionReviewInput,
  parseTransitionInput,
  parseUploadIntentPayload,
} from "@/lib/listening-review/input";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";

const INVALID_INPUT_MESSAGE = "Dữ liệu duyệt không hợp lệ.";

const completeContentChecklist = () => ({
  LINGUISTICALLY_CORRECT: true,
  ANSWER_UNIQUELY_DEFENSIBLE: true,
  DISTRACTORS_OR_VARIANTS_BOUNDED: true,
  EXPLANATION_SUPPORTED_BY_AUDIO: true,
  DIFFICULTY_AND_NATURALNESS_REVIEWED: true,
});

const completeDeliveryChecklist = () => ({
  USER_INITIATED_NO_AUTOPLAY: true,
  PLAYER_LABEL_ANNOUNCED: true,
  KEYBOARD_OR_TOUCH_OPERABLE: true,
  ANSWER_CONTROLS_AVAILABLE_WHEN_READY: true,
  RUNTIME_FAILURE_FAILS_CLOSED: true,
  TRANSCRIPT_HIDDEN_DURING_ATTEMPT: true,
  POST_SUBMISSION_TRANSCRIPT_BOUNDED: true,
  NO_PRIVATE_DISCLOSURE: true,
});

function createSessionInput() {
  return { idempotencyKey: "create-session-1" };
}

function assignmentInput() {
  return {
    sessionId: "session-1",
    role: "CONTENT_REVIEWER",
    reviewerUserId: "user-1",
    reviewerCode: "REV_001",
    expectedVersion: 0,
    idempotencyKey: "assign-reviewer-1",
  };
}

function transitionInput() {
  return {
    sessionId: "session-1",
    action: "START",
    expectedVersion: 1,
    idempotencyKey: "transition-1",
  };
}

function questionReviewInput() {
  return {
    sessionId: "session-1",
    questionId: "question-1",
    result: "PASS",
    checklist: completeContentChecklist(),
    note: null,
    verifiedUploadIds: ["upload-1"],
    expectedVersion: 2,
    idempotencyKey: "question-review-1",
  };
}

function deliveryCheckInput() {
  const cell = REPRESENTATIVE_DELIVERY_CELLS[0]!;
  return {
    sessionId: "session-1",
    cellKey: cell.cellKey,
    assetId: cell.assetId,
    questionType: cell.questionType,
    flow: cell.flow,
    browser: cell.browser,
    operatingSystem: cell.operatingSystem,
    deviceClass: cell.deviceClass,
    environment: cell.environment,
    assistiveTechnology: cell.assistiveTechnology,
    result: "PASS",
    checklist: completeDeliveryChecklist(),
    note: "Đã kiểm tra.",
    verifiedUploadIds: ["upload-2"],
    expectedVersion: 3,
    idempotencyKey: "delivery-check-1",
  };
}

function uploadIntentInput() {
  return {
    sessionId: "session-1",
    targetKind: "QUESTION",
    targetKey: "question-1",
    evidenceKind: "SCREENSHOT",
    declaredMimeType: "image/png",
    idempotencyKey: "upload-intent-1",
  };
}

const parserCases = [
  ["create session", parseCreateSessionInput, createSessionInput],
  ["assignment", parseAssignmentInput, assignmentInput],
  ["transition", parseTransitionInput, transitionInput],
  ["question review", parseQuestionReviewInput, questionReviewInput],
  ["delivery check", parseDeliveryCheckInput, deliveryCheckInput],
  ["upload intent", parseUploadIntentPayload, uploadIntentInput],
] as const;

describe("Listening review mutation input", () => {
  it("returns only the cloned create-session command allowlist", () => {
    const input = createSessionInput();

    const parsed = parseCreateSessionInput(input);

    expect(Object.keys(parsed)).toEqual(["idempotencyKey"]);
    expect(parsed).toEqual({ idempotencyKey: "create-session-1" });
    input.idempotencyKey = "changed";
    expect(parsed.idempotencyKey).toBe("create-session-1");
  });

  it("returns only the cloned assignment command allowlist", () => {
    const input = assignmentInput();

    const parsed = parseAssignmentInput(input);

    expect(Object.keys(parsed)).toEqual(["sessionId", "role", "reviewerUserId", "reviewerCode", "expectedVersion", "idempotencyKey"]);
    expect(parsed).toEqual({
      sessionId: "session-1",
      role: "CONTENT_REVIEWER",
      reviewerUserId: "user-1",
      reviewerCode: "REV_001",
      expectedVersion: 0,
      idempotencyKey: "assign-reviewer-1",
    });
    input.reviewerCode = "REV_002";
    expect(parsed.reviewerCode).toBe("REV_001");
  });

  it("returns only the cloned transition command allowlist", () => {
    const input = transitionInput();

    const parsed = parseTransitionInput(input);

    expect(Object.keys(parsed)).toEqual(["sessionId", "action", "expectedVersion", "idempotencyKey"]);
    expect(parsed).toEqual({ sessionId: "session-1", action: "START", expectedVersion: 1, idempotencyKey: "transition-1" });
    input.action = "VOID";
    expect(parsed.action).toBe("START");
  });

  it("returns only the cloned question-review command allowlist", () => {
    const input = questionReviewInput();

    const parsed = parseQuestionReviewInput(input);

    expect(Object.keys(parsed)).toEqual(["sessionId", "questionId", "result", "checklist", "note", "verifiedUploadIds", "expectedVersion", "idempotencyKey"]);
    expect(parsed).toEqual({
      sessionId: "session-1",
      questionId: "question-1",
      result: "PASS",
      checklist: completeContentChecklist(),
      note: null,
      verifiedUploadIds: ["upload-1"],
      expectedVersion: 2,
      idempotencyKey: "question-review-1",
    });
    input.checklist.LINGUISTICALLY_CORRECT = false;
    input.verifiedUploadIds[0] = "changed-upload";
    expect(parsed.checklist.LINGUISTICALLY_CORRECT).toBe(true);
    expect(parsed.verifiedUploadIds).toEqual(["upload-1"]);
  });

  it("returns only the cloned finite-catalog delivery-check command allowlist", () => {
    const input = deliveryCheckInput();

    const parsed = parseDeliveryCheckInput(input);

    expect(Object.keys(parsed)).toEqual([
      "sessionId", "cellKey", "assetId", "questionType", "flow", "browser", "operatingSystem", "deviceClass", "environment",
      "assistiveTechnology", "result", "checklist", "note", "verifiedUploadIds", "expectedVersion", "idempotencyKey",
    ]);
    expect(parsed).toEqual({ ...input, checklist: completeDeliveryChecklist(), verifiedUploadIds: ["upload-2"] });
    input.checklist.NO_PRIVATE_DISCLOSURE = false;
    input.verifiedUploadIds[0] = "changed-upload";
    expect(parsed.checklist.NO_PRIVATE_DISCLOSURE).toBe(true);
    expect(parsed.verifiedUploadIds).toEqual(["upload-2"]);
  });

  it("returns only the cloned upload-intent command allowlist", () => {
    const input = uploadIntentInput();

    const parsed = parseUploadIntentPayload(input);

    expect(Object.keys(parsed)).toEqual(["sessionId", "targetKind", "targetKey", "evidenceKind", "declaredMimeType", "idempotencyKey"]);
    expect(parsed).toEqual({
      sessionId: "session-1",
      targetKind: "QUESTION",
      targetKey: "question-1",
      evidenceKind: "SCREENSHOT",
      declaredMimeType: "image/png",
      idempotencyKey: "upload-intent-1",
    });
    input.declaredMimeType = "video/mp4";
    expect(parsed.declaredMimeType).toBe("image/png");
  });

  it.each([
    ["assignment sessionId", () => parseAssignmentInput({ ...assignmentInput(), sessionId: "   " })],
    ["assignment reviewerUserId", () => parseAssignmentInput({ ...assignmentInput(), reviewerUserId: "   " })],
    ["transition sessionId", () => parseTransitionInput({ ...transitionInput(), sessionId: "   " })],
    ["question-review sessionId", () => parseQuestionReviewInput({ ...questionReviewInput(), sessionId: "   " })],
    ["question-review questionId", () => parseQuestionReviewInput({ ...questionReviewInput(), questionId: "   " })],
    ["question-review verifiedUploadIds entry", () => parseQuestionReviewInput({ ...questionReviewInput(), verifiedUploadIds: ["   "] })],
    ["delivery-check sessionId", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), sessionId: "   " })],
    ["delivery-check cellKey", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), cellKey: "   " })],
    ["delivery-check verifiedUploadIds entry", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), verifiedUploadIds: ["   "] })],
    ["upload-intent sessionId", () => parseUploadIntentPayload({ ...uploadIntentInput(), sessionId: "   " })],
    ["upload-intent targetKey", () => parseUploadIntentPayload({ ...uploadIntentInput(), targetKey: "   " })],
  ])("rejects a blank %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["assignment sessionId", () => parseAssignmentInput({ ...assignmentInput(), sessionId: "s".repeat(129) })],
    ["assignment reviewerUserId", () => parseAssignmentInput({ ...assignmentInput(), reviewerUserId: "u".repeat(129) })],
    ["transition sessionId", () => parseTransitionInput({ ...transitionInput(), sessionId: "s".repeat(129) })],
    ["question-review sessionId", () => parseQuestionReviewInput({ ...questionReviewInput(), sessionId: "s".repeat(129) })],
    ["question-review questionId", () => parseQuestionReviewInput({ ...questionReviewInput(), questionId: "q".repeat(129) })],
    ["question-review verifiedUploadIds entry", () => parseQuestionReviewInput({ ...questionReviewInput(), verifiedUploadIds: ["u".repeat(129)] })],
    ["delivery-check sessionId", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), sessionId: "s".repeat(129) })],
    ["delivery-check cellKey", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), cellKey: "c".repeat(257) })],
    ["delivery-check verifiedUploadIds entry", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), verifiedUploadIds: ["u".repeat(129)] })],
    ["upload-intent sessionId", () => parseUploadIntentPayload({ ...uploadIntentInput(), sessionId: "s".repeat(129) })],
    ["upload-intent targetKey", () => parseUploadIntentPayload({ ...uploadIntentInput(), targetKey: "q".repeat(257) })],
  ])("rejects an overlong %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["create session", () => parseCreateSessionInput({ idempotencyKey: "" })],
    ["assignment", () => parseAssignmentInput({ ...assignmentInput(), idempotencyKey: "" })],
    ["transition", () => parseTransitionInput({ ...transitionInput(), idempotencyKey: "" })],
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), idempotencyKey: "" })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), idempotencyKey: "" })],
    ["upload intent", () => parseUploadIntentPayload({ ...uploadIntentInput(), idempotencyKey: "" })],
  ])("rejects a blank idempotency key for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["create session", () => parseCreateSessionInput({ idempotencyKey: "khóa" })],
    ["assignment", () => parseAssignmentInput({ ...assignmentInput(), idempotencyKey: "khóa" })],
    ["transition", () => parseTransitionInput({ ...transitionInput(), idempotencyKey: "khóa" })],
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), idempotencyKey: "khóa" })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), idempotencyKey: "khóa" })],
    ["upload intent", () => parseUploadIntentPayload({ ...uploadIntentInput(), idempotencyKey: "khóa" })],
  ])("rejects a non-ASCII idempotency key for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["create session", () => parseCreateSessionInput({ idempotencyKey: "a".repeat(129) })],
    ["assignment", () => parseAssignmentInput({ ...assignmentInput(), idempotencyKey: "a".repeat(129) })],
    ["transition", () => parseTransitionInput({ ...transitionInput(), idempotencyKey: "a".repeat(129) })],
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), idempotencyKey: "a".repeat(129) })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), idempotencyKey: "a".repeat(129) })],
    ["upload intent", () => parseUploadIntentPayload({ ...uploadIntentInput(), idempotencyKey: "a".repeat(129) })],
  ])("rejects an overlong idempotency key for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each(parserCases)("rejects unexpected own keys for %s", (_, parse, makeInput) => {
    expect(() => parse({ ...makeInput(), unexpected: true })).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each(parserCases)("rejects inherited fields for %s", (_, parse, makeInput) => {
    expect(() => parse(Object.create(makeInput()))).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each(parserCases)("rejects arrays where an object is required for %s", (_, parse) => {
    expect(() => parse([])).toThrow(INVALID_INPUT_MESSAGE);
  });

  it("rejects symbol keys attached to a nested upload-ID array", () => {
    const input = questionReviewInput();
    Object.defineProperty(input.verifiedUploadIds, Symbol("unexpected"), {
      enumerable: true,
      value: "unexpected",
    });

    expect(() => parseQuestionReviewInput(input)).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["assignment", () => parseAssignmentInput({ ...assignmentInput(), expectedVersion: 1.5 })],
    ["transition", () => parseTransitionInput({ ...transitionInput(), expectedVersion: 1.5 })],
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), expectedVersion: 1.5 })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), expectedVersion: 2.5 })],
  ])("rejects a non-integer expected version for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["assignment", () => parseAssignmentInput({ ...assignmentInput(), expectedVersion: -1 })],
    ["transition", () => parseTransitionInput({ ...transitionInput(), expectedVersion: -1 })],
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), expectedVersion: -1 })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), expectedVersion: -1 })],
  ])("rejects a negative expected version for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["assignment role", () => parseAssignmentInput({ ...assignmentInput(), role: "ADMIN" })],
    ["transition action", () => parseTransitionInput({ ...transitionInput(), action: "PUBLISH" })],
    ["question-review result", () => parseQuestionReviewInput({ ...questionReviewInput(), result: "APPROVED" })],
    ["delivery-check assetId", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), assetId: "asset-3" })],
    ["delivery-check questionType", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), questionType: "LISTENING_ESSAY" })],
    ["delivery-check flow", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), flow: "HOMEWORK" })],
    ["delivery-check browser", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), browser: "OPERA" })],
    ["delivery-check operatingSystem", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), operatingSystem: "LINUX" })],
    ["delivery-check deviceClass", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), deviceClass: "WATCH" })],
    ["delivery-check environment", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), environment: "REMOTE" })],
    ["delivery-check assistiveTechnology", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), assistiveTechnology: "JAWS" })],
    ["delivery-check result", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), result: "APPROVED" })],
    ["upload-intent targetKind", () => parseUploadIntentPayload({ ...uploadIntentInput(), targetKind: "SESSION" })],
    ["upload-intent evidenceKind", () => parseUploadIntentPayload({ ...uploadIntentInput(), evidenceKind: "AUDIO" })],
    ["upload-intent declaredMimeType", () => parseUploadIntentPayload({ ...uploadIntentInput(), declaredMimeType: "audio/mpeg" })],
  ])("rejects an invalid %s enum", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it("enforces the reviewer-code format", () => {
    expect(() => parseAssignmentInput({ ...assignmentInput(), reviewerCode: "ab" })).toThrow(INVALID_INPUT_MESSAGE);
    expect(() => parseAssignmentInput({ ...assignmentInput(), reviewerCode: "A".repeat(33) })).toThrow(INVALID_INPUT_MESSAGE);
    expect(parseAssignmentInput({ ...assignmentInput(), reviewerCode: "A-2" }).reviewerCode).toBe("A-2");
  });

  it("accepts only the seven declared evidence MIME types", () => {
    const accepted = [
      "image/png", "image/jpeg", "image/webp", "text/plain", "application/json", "video/mp4", "video/webm",
    ];

    for (const declaredMimeType of accepted) {
      expect(parseUploadIntentPayload({ ...uploadIntentInput(), declaredMimeType }).declaredMimeType).toBe(declaredMimeType);
    }
    expect(() => parseUploadIntentPayload({ ...uploadIntentInput(), declaredMimeType: "audio/mpeg" })).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), verifiedUploadIds: ["upload-1", "upload-1"] })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), verifiedUploadIds: ["upload-1", "upload-1"] })],
  ])("rejects duplicate verified upload IDs for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it("requires bounded verified upload IDs with PASS evidence", () => {
    expect(() => parseQuestionReviewInput({ ...questionReviewInput(), verifiedUploadIds: [] })).toThrow(INVALID_INPUT_MESSAGE);
    expect(() => parseDeliveryCheckInput({ ...deliveryCheckInput(), verifiedUploadIds: Array.from({ length: 9 }, (_, index) => `upload-${index}`) })).toThrow(INVALID_INPUT_MESSAGE);
  });

  it("permits zero to eight unique upload IDs for non-PASS decisions", () => {
    expect(parseQuestionReviewInput({
      ...questionReviewInput(),
      result: "NEEDS_CHANGES",
      checklist: { LINGUISTICALLY_CORRECT: false },
      verifiedUploadIds: [],
    }).verifiedUploadIds).toEqual([]);
    expect(() => parseDeliveryCheckInput({
      ...deliveryCheckInput(),
      result: "BLOCKED",
      checklist: { NO_PRIVATE_DISCLOSURE: false },
      verifiedUploadIds: ["upload-1", "upload-1"],
    })).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["question review", () => parseQuestionReviewInput({ ...questionReviewInput(), note: "n".repeat(2001) })],
    ["delivery check", () => parseDeliveryCheckInput({ ...deliveryCheckInput(), note: "n".repeat(2001) })],
  ])("rejects an overlong note for %s", (_, parse) => {
    expect(parse).toThrow(INVALID_INPUT_MESSAGE);
  });

  it("rejects a delivery tuple that is not an exact server-catalog cell", () => {
    expect(() => parseDeliveryCheckInput({ ...deliveryCheckInput(), operatingSystem: "IOS" })).toThrow(INVALID_INPUT_MESSAGE);
  });

  it.each([
    ["create session", parseCreateSessionInput, createSessionInput, "idempotencyKey"],
    ["assignment", parseAssignmentInput, assignmentInput, "reviewerCode"],
    ["transition", parseTransitionInput, transitionInput, "action"],
    ["question review", parseQuestionReviewInput, questionReviewInput, "result"],
    ["delivery check", parseDeliveryCheckInput, deliveryCheckInput, "result"],
    ["upload intent", parseUploadIntentPayload, uploadIntentInput, "declaredMimeType"],
  ] as const)("rejects an accessor-backed %s value without invoking it", (_, parse, makeInput, key) => {
    let calls = 0;
    const input = makeInput();
    Object.defineProperty(input, key, {
      enumerable: true,
      get() {
        calls += 1;
        return undefined;
      },
    });

    expect(() => parse(input)).toThrow(INVALID_INPUT_MESSAGE);
    expect(calls).toBe(0);
  });

  it.each(parserCases)("rejects a throwing proxy for %s", (_, parse, makeInput) => {
    const input = new Proxy(makeInput(), {
      ownKeys() {
        throw new Error("proxy trap");
      },
    });

    expect(() => parse(input)).toThrow(INVALID_INPUT_MESSAGE);
  });
});
