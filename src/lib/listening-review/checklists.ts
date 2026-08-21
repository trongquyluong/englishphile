import type {
  ContentChecklistKey,
  DeliveryChecklistKey,
  ReviewChecklist,
  ReviewResult,
} from "@/lib/listening-review/types";

export const CONTENT_CHECKLIST_KEYS = [
  "LINGUISTICALLY_CORRECT",
  "ANSWER_UNIQUELY_DEFENSIBLE",
  "DISTRACTORS_OR_VARIANTS_BOUNDED",
  "EXPLANATION_SUPPORTED_BY_AUDIO",
  "DIFFICULTY_AND_NATURALNESS_REVIEWED",
] as const satisfies readonly ContentChecklistKey[];

export const DELIVERY_CHECKLIST_KEYS = [
  "USER_INITIATED_NO_AUTOPLAY",
  "PLAYER_LABEL_ANNOUNCED",
  "KEYBOARD_OR_TOUCH_OPERABLE",
  "ANSWER_CONTROLS_AVAILABLE_WHEN_READY",
  "RUNTIME_FAILURE_FAILS_CLOSED",
  "TRANSCRIPT_HIDDEN_DURING_ATTEMPT",
  "POST_SUBMISSION_TRANSCRIPT_BOUNDED",
  "NO_PRIVATE_DISCLOSURE",
] as const satisfies readonly DeliveryChecklistKey[];

export type ChecklistKind = "CONTENT" | "DELIVERY";
type ChecklistKeyForKind<K extends ChecklistKind> = K extends "CONTENT" ? ContentChecklistKey : DeliveryChecklistKey;

export type ChecklistValidationIssue =
  | "INVALID_KIND"
  | "INVALID_REVIEW_RESULT"
  | "INVALID_CHECKLIST"
  | "INHERITED_OR_NON_PLAIN_CHECKLIST"
  | "ACCESSOR_NOT_ALLOWED"
  | "UNKNOWN_CHECKLIST_KEY"
  | "MISSING_PASS_CHECKLIST_KEY"
  | "NON_BOOLEAN_CHECKLIST_VALUE"
  | "PASS_CHECKLIST_VALUE_MUST_BE_TRUE";

export type ChecklistValidationResult<K extends string> =
  | { ok: true; checklist: ReviewChecklist<K> }
  | { ok: false; issues: readonly ChecklistValidationIssue[] };

const MAX_ISSUES = 16;
const REVIEW_RESULTS: readonly ReviewResult[] = ["PASS", "NEEDS_CHANGES", "BLOCKED"];

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function appendIssue(issues: ChecklistValidationIssue[], issue: ChecklistValidationIssue): void {
  if (issues.length < MAX_ISSUES && !issues.includes(issue)) issues.push(issue);
}

function readOwnDataProperty(value: Record<string, unknown>, key: string): { present: boolean; valid: boolean; value?: unknown } {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (!descriptor) return { present: false, valid: true };
  if (!("value" in descriptor)) return { present: true, valid: false };
  return { present: true, valid: true, value: descriptor.value };
}

function keysFor(kind: ChecklistKind): readonly string[] {
  return kind === "CONTENT" ? CONTENT_CHECKLIST_KEYS : DELIVERY_CHECKLIST_KEYS;
}

export function validateCompletedChecklist<K extends ChecklistKind>(
  kind: K,
  value: unknown,
): ChecklistValidationResult<ChecklistKeyForKind<K>> {
  const issues: ChecklistValidationIssue[] = [];
  if (kind !== "CONTENT" && kind !== "DELIVERY") appendIssue(issues, "INVALID_KIND");
  if (!isPlainRecord(value)) {
    appendIssue(issues, "INVALID_CHECKLIST");
    return { ok: false, issues };
  }

  const result = readOwnDataProperty(value, "result");
  if (!result.valid || !REVIEW_RESULTS.includes(result.value as ReviewResult)) appendIssue(issues, "INVALID_REVIEW_RESULT");

  const checklistField = readOwnDataProperty(value, "checklist");
  if (!checklistField.valid || !isPlainRecord(checklistField.value)) {
    appendIssue(issues, "INVALID_CHECKLIST");
    return { ok: false, issues };
  }

  const checklist = checklistField.value;
  const allowedKeys = keysFor(kind);
  const allowedKeySet = new Set<string>(allowedKeys);
  const ownKeys = Reflect.ownKeys(checklist);
  if (Object.getPrototypeOf(checklist) !== Object.prototype && Object.getPrototypeOf(checklist) !== null) {
    appendIssue(issues, "INHERITED_OR_NON_PLAIN_CHECKLIST");
  }
  for (const key of ownKeys) {
    if (typeof key !== "string" || !allowedKeySet.has(key)) appendIssue(issues, "UNKNOWN_CHECKLIST_KEY");
  }

  const validated: Partial<Record<string, boolean>> = {};
  for (const key of allowedKeys) {
    const property = readOwnDataProperty(checklist, key);
    if (!property.valid) {
      appendIssue(issues, "ACCESSOR_NOT_ALLOWED");
      continue;
    }
    if (!property.present) {
      if (result.value === "PASS") appendIssue(issues, "MISSING_PASS_CHECKLIST_KEY");
      continue;
    }
    if (typeof property.value !== "boolean") {
      appendIssue(issues, "NON_BOOLEAN_CHECKLIST_VALUE");
      continue;
    }
    if (result.value === "PASS" && property.value !== true) {
      appendIssue(issues, "PASS_CHECKLIST_VALUE_MUST_BE_TRUE");
      continue;
    }
    validated[key] = property.value;
  }

  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, checklist: Object.freeze(validated) as ReviewChecklist<ChecklistKeyForKind<K>> };
}
