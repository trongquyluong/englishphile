import { z } from "zod";

import {
  CONTENT_CHECKLIST_KEYS,
  DELIVERY_CHECKLIST_KEYS,
  validateCompletedChecklist,
} from "@/lib/listening-review/checklists";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";
import {
  EVIDENCE_KINDS,
  REVIEW_RESULTS,
  REVIEW_ROLES,
} from "@/lib/listening-review/types";
import type {
  AssistiveTechnology,
  ContentChecklistKey,
  DeliveryChecklistKey,
  DeliveryEnvironment,
  EvidenceKind,
  LearnerFlow,
  ListeningAssetId,
  ReviewBrowser,
  ReviewChecklist,
  ReviewDeviceClass,
  ReviewOperatingSystem,
  ReviewResult,
  ReviewRole,
} from "@/lib/listening-review/types";

const INVALID_INPUT_MESSAGE = "Dữ liệu duyệt không hợp lệ.";
const MAX_INPUT_DEPTH = 4;
const MAX_INPUT_OBJECT_KEYS = 32;
const MAX_INPUT_ARRAY_ITEMS = 16;
const MAX_INPUT_STRING_LENGTH = 4096;
const MAX_IDENTIFIER_LENGTH = 128;
const MAX_TARGET_KEY_LENGTH = 256;
const MAX_NOTE_LENGTH = 2000;
const MAX_IDEMPOTENCY_KEY_LENGTH = 128;

const REVIEW_ACTIONS = ["START", "READY_FOR_SIGN_OFF", "FINALIZED", "VOID"] as const;
const LISTENING_ASSET_IDS = [
  "phase2-listening-pilot-001:voa-asset-01",
  "phase2-listening-pilot-001:voa-asset-02",
] as const satisfies readonly ListeningAssetId[];
const QUESTION_TYPES = ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] as const;
const LEARNER_FLOWS = ["PRACTICE", "DIAGNOSTIC", "CONTEST"] as const satisfies readonly LearnerFlow[];
const REVIEW_BROWSERS = ["CHROME", "EDGE", "FIREFOX", "SAFARI"] as const satisfies readonly ReviewBrowser[];
const REVIEW_OPERATING_SYSTEMS = ["WINDOWS", "MACOS", "ANDROID", "IOS"] as const satisfies readonly ReviewOperatingSystem[];
const REVIEW_DEVICE_CLASSES = ["DESKTOP", "PHONE", "TABLET"] as const satisfies readonly ReviewDeviceClass[];
const DELIVERY_ENVIRONMENTS = ["PHYSICAL", "CLOUD_DEVICE", "EMULATED"] as const satisfies readonly DeliveryEnvironment[];
const ASSISTIVE_TECHNOLOGIES = ["NONE", "NVDA", "VOICEOVER", "TALKBACK"] as const satisfies readonly AssistiveTechnology[];

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
  "application/json",
  "video/mp4",
  "video/webm",
] as const;

export type AllowedEvidenceMime = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

export type ParsedCreateSessionCommand = {
  idempotencyKey: string;
};

export type ParsedAssignmentCommand = {
  sessionId: string;
  role: ReviewRole;
  reviewerUserId: string;
  reviewerCode: string;
  expectedVersion: number;
  idempotencyKey: string;
};

export type ParsedTransitionCommand = {
  sessionId: string;
  action: "START" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID";
  expectedVersion: number;
  idempotencyKey: string;
};

export type ParsedUploadIntentCommand = {
  sessionId: string;
  targetKind: "QUESTION" | "DELIVERY";
  targetKey: string;
  evidenceKind: EvidenceKind;
  declaredMimeType: AllowedEvidenceMime;
  idempotencyKey: string;
};

export type ParsedQuestionReviewCommand = {
  sessionId: string;
  questionId: string;
  result: ReviewResult;
  checklist: ReviewChecklist<ContentChecklistKey>;
  note: string | null;
  verifiedUploadIds: readonly string[];
  expectedVersion: number;
  idempotencyKey: string;
};

export type ParsedDeliveryCheckCommand = {
  sessionId: string;
  cellKey: string;
  assetId: ListeningAssetId;
  questionType: "LISTENING_MCQ" | "LISTENING_SHORT_ANSWER";
  flow: LearnerFlow;
  browser: ReviewBrowser;
  operatingSystem: ReviewOperatingSystem;
  deviceClass: ReviewDeviceClass;
  environment: DeliveryEnvironment;
  assistiveTechnology: AssistiveTechnology;
  result: ReviewResult;
  checklist: ReviewChecklist<DeliveryChecklistKey>;
  note: string | null;
  verifiedUploadIds: readonly string[];
  expectedVersion: number;
  idempotencyKey: string;
};

export class ListeningReviewInputError extends Error {
  constructor() {
    super(INVALID_INPUT_MESSAGE);
    this.name = "ListeningReviewInputError";
  }
}

function rejectInput(): never {
  throw new ListeningReviewInputError();
}

function isArrayIndex(key: string, length: number): boolean {
  const index = Number(key);
  return Number.isInteger(index) && index >= 0 && index < length && String(index) === key;
}

function cloneHostileInput(value: unknown, depth = 0): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") {
    if (value.length > MAX_INPUT_STRING_LENGTH) rejectInput();
    return value;
  }
  if (typeof value !== "object" || depth > MAX_INPUT_DEPTH) rejectInput();

  const prototype = Object.getPrototypeOf(value);
  const descriptors = Object.getOwnPropertyDescriptors(value);

  if (Array.isArray(value)) {
    if (prototype !== Array.prototype) rejectInput();
    const lengthDescriptor = descriptors.length;
    if (!lengthDescriptor || !("value" in lengthDescriptor) || lengthDescriptor.enumerable || !Number.isSafeInteger(lengthDescriptor.value)) {
      rejectInput();
    }
    const length = lengthDescriptor.value;
    if (length < 0 || length > MAX_INPUT_ARRAY_ITEMS) rejectInput();

    const entries = Object.entries(descriptors);
    if (entries.length !== length + 1 || Reflect.ownKeys(descriptors).length !== entries.length) rejectInput();
    const cloned: unknown[] = [];
    for (let index = 0; index < length; index += 1) {
      const key = String(index);
      const descriptor = descriptors[key];
      if (!descriptor || !("value" in descriptor) || !descriptor.enumerable || !isArrayIndex(key, length)) rejectInput();
      cloned.push(cloneHostileInput(descriptor.value, depth + 1));
    }
    return cloned;
  }

  if (prototype !== Object.prototype && prototype !== null) rejectInput();
  const entries = Object.entries(descriptors);
  if (entries.length > MAX_INPUT_OBJECT_KEYS || Reflect.ownKeys(descriptors).length !== entries.length) rejectInput();

  const cloned = Object.create(null) as Record<string, unknown>;
  for (const [key, descriptor] of entries) {
    if (!("value" in descriptor) || !descriptor.enumerable) rejectInput();
    cloned[key] = cloneHostileInput(descriptor.value, depth + 1);
  }
  return cloned;
}

function safeCloneForParsing(value: unknown): unknown {
  try {
    return cloneHostileInput(value);
  } catch {
    return rejectInput();
  }
}

const identifierSchema = z.string()
  .min(1)
  .max(MAX_IDENTIFIER_LENGTH)
  .refine((value) => value.trim().length > 0);
const targetKeySchema = z.string()
  .min(1)
  .max(MAX_TARGET_KEY_LENGTH)
  .refine((value) => value.trim().length > 0);
const expectedVersionSchema = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const idempotencyKeySchema = z.string()
  .min(1)
  .max(MAX_IDEMPOTENCY_KEY_LENGTH)
  .regex(/^[\x21-\x7e]+$/);

const contentChecklistSchema = z.object({
  LINGUISTICALLY_CORRECT: z.boolean().optional(),
  ANSWER_UNIQUELY_DEFENSIBLE: z.boolean().optional(),
  DISTRACTORS_OR_VARIANTS_BOUNDED: z.boolean().optional(),
  EXPLANATION_SUPPORTED_BY_AUDIO: z.boolean().optional(),
  DIFFICULTY_AND_NATURALNESS_REVIEWED: z.boolean().optional(),
}).strict();

const deliveryChecklistSchema = z.object({
  USER_INITIATED_NO_AUTOPLAY: z.boolean().optional(),
  PLAYER_LABEL_ANNOUNCED: z.boolean().optional(),
  KEYBOARD_OR_TOUCH_OPERABLE: z.boolean().optional(),
  ANSWER_CONTROLS_AVAILABLE_WHEN_READY: z.boolean().optional(),
  RUNTIME_FAILURE_FAILS_CLOSED: z.boolean().optional(),
  TRANSCRIPT_HIDDEN_DURING_ATTEMPT: z.boolean().optional(),
  POST_SUBMISSION_TRANSCRIPT_BOUNDED: z.boolean().optional(),
  NO_PRIVATE_DISCLOSURE: z.boolean().optional(),
}).strict();

const createSessionSchema = z.object({
  idempotencyKey: idempotencyKeySchema,
}).strict();

const assignmentSchema = z.object({
  sessionId: identifierSchema,
  role: z.enum(REVIEW_ROLES),
  reviewerUserId: identifierSchema,
  reviewerCode: z.string().regex(/^[A-Z][A-Z0-9_-]{2,31}$/),
  expectedVersion: expectedVersionSchema,
  idempotencyKey: idempotencyKeySchema,
}).strict();

const transitionSchema = z.object({
  sessionId: identifierSchema,
  action: z.enum(REVIEW_ACTIONS),
  expectedVersion: expectedVersionSchema,
  idempotencyKey: idempotencyKeySchema,
}).strict();

const questionReviewSchema = z.object({
  sessionId: identifierSchema,
  questionId: identifierSchema,
  result: z.enum(REVIEW_RESULTS),
  checklist: contentChecklistSchema,
  note: z.string().max(MAX_NOTE_LENGTH).nullable(),
  verifiedUploadIds: z.array(identifierSchema).max(8),
  expectedVersion: expectedVersionSchema,
  idempotencyKey: idempotencyKeySchema,
}).strict();

const deliveryCheckSchema = z.object({
  sessionId: identifierSchema,
  cellKey: targetKeySchema,
  assetId: z.enum(LISTENING_ASSET_IDS),
  questionType: z.enum(QUESTION_TYPES),
  flow: z.enum(LEARNER_FLOWS),
  browser: z.enum(REVIEW_BROWSERS),
  operatingSystem: z.enum(REVIEW_OPERATING_SYSTEMS),
  deviceClass: z.enum(REVIEW_DEVICE_CLASSES),
  environment: z.enum(DELIVERY_ENVIRONMENTS),
  assistiveTechnology: z.enum(ASSISTIVE_TECHNOLOGIES),
  result: z.enum(REVIEW_RESULTS),
  checklist: deliveryChecklistSchema,
  note: z.string().max(MAX_NOTE_LENGTH).nullable(),
  verifiedUploadIds: z.array(identifierSchema).max(8),
  expectedVersion: expectedVersionSchema,
  idempotencyKey: idempotencyKeySchema,
}).strict();

const uploadIntentSchema = z.object({
  sessionId: identifierSchema,
  targetKind: z.enum(["QUESTION", "DELIVERY"]),
  targetKey: targetKeySchema,
  evidenceKind: z.enum(EVIDENCE_KINDS),
  declaredMimeType: z.enum(ALLOWED_EVIDENCE_MIME_TYPES),
  idempotencyKey: idempotencyKeySchema,
}).strict();

function parseWithSchema<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(safeCloneForParsing(input));
  if (!parsed.success) rejectInput();
  return parsed.data;
}

function validateVerifiedUploadIds(result: ReviewResult, verifiedUploadIds: readonly string[]): void {
  if (verifiedUploadIds.length > 8 || (result === "PASS" && verifiedUploadIds.length < 1)) rejectInput();
  if (new Set(verifiedUploadIds).size !== verifiedUploadIds.length) rejectInput();
}

function cloneContentChecklist(checklist: ReviewChecklist<ContentChecklistKey>): ReviewChecklist<ContentChecklistKey> {
  const cloned: Partial<Record<ContentChecklistKey, boolean>> = {};
  for (const key of CONTENT_CHECKLIST_KEYS) {
    const value = checklist[key];
    if (value !== undefined) cloned[key] = value;
  }
  return Object.freeze(cloned);
}

function cloneDeliveryChecklist(checklist: ReviewChecklist<DeliveryChecklistKey>): ReviewChecklist<DeliveryChecklistKey> {
  const cloned: Partial<Record<DeliveryChecklistKey, boolean>> = {};
  for (const key of DELIVERY_CHECKLIST_KEYS) {
    const value = checklist[key];
    if (value !== undefined) cloned[key] = value;
  }
  return Object.freeze(cloned);
}

export function parseCreateSessionInput(input: unknown): ParsedCreateSessionCommand {
  const parsed = parseWithSchema(createSessionSchema, input);
  return { idempotencyKey: parsed.idempotencyKey };
}

export function parseAssignmentInput(input: unknown): ParsedAssignmentCommand {
  const parsed = parseWithSchema(assignmentSchema, input);
  return {
    sessionId: parsed.sessionId,
    role: parsed.role,
    reviewerUserId: parsed.reviewerUserId,
    reviewerCode: parsed.reviewerCode,
    expectedVersion: parsed.expectedVersion,
    idempotencyKey: parsed.idempotencyKey,
  };
}

export function parseTransitionInput(input: unknown): ParsedTransitionCommand {
  const parsed = parseWithSchema(transitionSchema, input);
  return {
    sessionId: parsed.sessionId,
    action: parsed.action,
    expectedVersion: parsed.expectedVersion,
    idempotencyKey: parsed.idempotencyKey,
  };
}

export function parseQuestionReviewInput(input: unknown): ParsedQuestionReviewCommand {
  const parsed = parseWithSchema(questionReviewSchema, input);
  validateVerifiedUploadIds(parsed.result, parsed.verifiedUploadIds);
  const checklistValidation = validateCompletedChecklist("CONTENT", { result: parsed.result, checklist: parsed.checklist });
  if (!checklistValidation.ok) rejectInput();

  return {
    sessionId: parsed.sessionId,
    questionId: parsed.questionId,
    result: parsed.result,
    checklist: cloneContentChecklist(checklistValidation.checklist),
    note: parsed.note,
    verifiedUploadIds: Object.freeze([...parsed.verifiedUploadIds]),
    expectedVersion: parsed.expectedVersion,
    idempotencyKey: parsed.idempotencyKey,
  };
}

export function parseDeliveryCheckInput(input: unknown): ParsedDeliveryCheckCommand {
  const parsed = parseWithSchema(deliveryCheckSchema, input);
  validateVerifiedUploadIds(parsed.result, parsed.verifiedUploadIds);
  const checklistValidation = validateCompletedChecklist("DELIVERY", { result: parsed.result, checklist: parsed.checklist });
  if (!checklistValidation.ok) rejectInput();

  const catalogCell = REPRESENTATIVE_DELIVERY_CELLS.find((cell) => (
    cell.cellKey === parsed.cellKey
    && cell.assetId === parsed.assetId
    && cell.questionType === parsed.questionType
    && cell.flow === parsed.flow
    && cell.browser === parsed.browser
    && cell.operatingSystem === parsed.operatingSystem
    && cell.deviceClass === parsed.deviceClass
    && cell.environment === parsed.environment
    && cell.assistiveTechnology === parsed.assistiveTechnology
  ));
  if (!catalogCell) rejectInput();

  return {
    sessionId: parsed.sessionId,
    cellKey: parsed.cellKey,
    assetId: parsed.assetId,
    questionType: parsed.questionType,
    flow: parsed.flow,
    browser: parsed.browser,
    operatingSystem: parsed.operatingSystem,
    deviceClass: parsed.deviceClass,
    environment: parsed.environment,
    assistiveTechnology: parsed.assistiveTechnology,
    result: parsed.result,
    checklist: cloneDeliveryChecklist(checklistValidation.checklist),
    note: parsed.note,
    verifiedUploadIds: Object.freeze([...parsed.verifiedUploadIds]),
    expectedVersion: parsed.expectedVersion,
    idempotencyKey: parsed.idempotencyKey,
  };
}

export function parseUploadIntentPayload(input: unknown): ParsedUploadIntentCommand {
  const parsed = parseWithSchema(uploadIntentSchema, input);
  return {
    sessionId: parsed.sessionId,
    targetKind: parsed.targetKind,
    targetKey: parsed.targetKey,
    evidenceKind: parsed.evidenceKind,
    declaredMimeType: parsed.declaredMimeType,
    idempotencyKey: parsed.idempotencyKey,
  };
}
