import { describe, expect, it } from "vitest";

import {
  CONTENT_CHECKLIST_KEYS,
  DELIVERY_CHECKLIST_KEYS,
  validateCompletedChecklist,
} from "@/lib/listening-review/checklists";

const completeContentChecklist = {
  LINGUISTICALLY_CORRECT: true,
  ANSWER_UNIQUELY_DEFENSIBLE: true,
  DISTRACTORS_OR_VARIANTS_BOUNDED: true,
  EXPLANATION_SUPPORTED_BY_AUDIO: true,
  DIFFICULTY_AND_NATURALNESS_REVIEWED: true,
} as const;

const completeDeliveryChecklist = {
  USER_INITIATED_NO_AUTOPLAY: true,
  PLAYER_LABEL_ANNOUNCED: true,
  KEYBOARD_OR_TOUCH_OPERABLE: true,
  ANSWER_CONTROLS_AVAILABLE_WHEN_READY: true,
  RUNTIME_FAILURE_FAILS_CLOSED: true,
  TRANSCRIPT_HIDDEN_DURING_ATTEMPT: true,
  POST_SUBMISSION_TRANSCRIPT_BOUNDED: true,
  NO_PRIVATE_DISCLOSURE: true,
} as const;

describe("Listening review checklist policy", () => {
  it("publishes the fixed content and delivery checklist key orders", () => {
    expect(CONTENT_CHECKLIST_KEYS).toEqual([
      "LINGUISTICALLY_CORRECT",
      "ANSWER_UNIQUELY_DEFENSIBLE",
      "DISTRACTORS_OR_VARIANTS_BOUNDED",
      "EXPLANATION_SUPPORTED_BY_AUDIO",
      "DIFFICULTY_AND_NATURALNESS_REVIEWED",
    ]);
    expect(DELIVERY_CHECKLIST_KEYS).toEqual([
      "USER_INITIATED_NO_AUTOPLAY",
      "PLAYER_LABEL_ANNOUNCED",
      "KEYBOARD_OR_TOUCH_OPERABLE",
      "ANSWER_CONTROLS_AVAILABLE_WHEN_READY",
      "RUNTIME_FAILURE_FAILS_CLOSED",
      "TRANSCRIPT_HIDDEN_DURING_ATTEMPT",
      "POST_SUBMISSION_TRANSCRIPT_BOUNDED",
      "NO_PRIVATE_DISCLOSURE",
    ]);
  });

  it("accepts a complete PASS checklist as an immutable typed copy", () => {
    const input = { result: "PASS", checklist: { ...completeContentChecklist } as Record<string, boolean> };
    const outcome = validateCompletedChecklist("CONTENT", input);

    expect(outcome).toEqual({ ok: true, checklist: completeContentChecklist });
    if (!outcome.ok) throw new Error("Expected a validated checklist");
    input.checklist.LINGUISTICALLY_CORRECT = false;
    expect(outcome.checklist.LINGUISTICALLY_CORRECT).toBe(true);
  });

  it.each([
    ["missing key", { result: "PASS", checklist: { ...completeContentChecklist, LINGUISTICALLY_CORRECT: undefined } }],
    ["false PASS value", { result: "PASS", checklist: { ...completeContentChecklist, LINGUISTICALLY_CORRECT: false } }],
    ["non-boolean value", { result: "PASS", checklist: { ...completeContentChecklist, LINGUISTICALLY_CORRECT: "true" } }],
    ["extra key", { result: "PASS", checklist: { ...completeContentChecklist, EXTRA: true } }],
  ])("rejects %s in a PASS checklist", (_, value) => {
    const outcome = validateCompletedChecklist("CONTENT", value);

    expect(outcome.ok).toBe(false);
    if (outcome.ok) throw new Error("Expected checklist rejection");
    expect(outcome.issues).not.toHaveLength(0);
    expect(outcome.issues.length).toBeLessThanOrEqual(16);
  });

  it("rejects inherited checklist keys and accessors without invoking them", () => {
    const inherited = Object.create(completeDeliveryChecklist) as Record<string, unknown>;
    const inheritedOutcome = validateCompletedChecklist("DELIVERY", { result: "PASS", checklist: inherited });
    expect(inheritedOutcome.ok).toBe(false);

    let getterCalls = 0;
    const accessorChecklist = { ...completeDeliveryChecklist } as Record<string, unknown>;
    Object.defineProperty(accessorChecklist, "NO_PRIVATE_DISCLOSURE", {
      enumerable: true,
      get() {
        getterCalls += 1;
        return true;
      },
    });

    const accessorOutcome = validateCompletedChecklist("DELIVERY", { result: "PASS", checklist: accessorChecklist });
    expect(accessorOutcome.ok).toBe(false);
    expect(getterCalls).toBe(0);
  });

  it.each(["NEEDS_CHANGES", "BLOCKED"] as const)("allows an allowlisted partial checklist for %s", (result) => {
    const outcome = validateCompletedChecklist("DELIVERY", {
      result,
      checklist: { USER_INITIATED_NO_AUTOPLAY: false },
    });

    expect(outcome).toEqual({ ok: true, checklist: { USER_INITIATED_NO_AUTOPLAY: false } });
  });

  it("still rejects extra keys in partial non-PASS checklists", () => {
    const outcome = validateCompletedChecklist("DELIVERY", {
      result: "BLOCKED",
      checklist: { USER_INITIATED_NO_AUTOPLAY: false, EXTRA: true },
    });

    expect(outcome.ok).toBe(false);
  });
});
