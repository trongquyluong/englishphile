"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth/session";
import {
  parseAssignmentInput,
  parseCreateSessionInput,
  parseDeliveryCheckInput,
  parseQuestionReviewInput,
  parseTransitionInput,
} from "@/lib/listening-review/input";
import { requireListeningReviewFeature } from "@/lib/listening-review/feature";
import { createListeningCreateDiagnostics } from "@/lib/listening-review/create-diagnostics";
import { diagnoseCanonicalListeningSnapshotProvenance } from "@/lib/listening-review/snapshot";
import {
  createListeningReviewService,
  ListeningReviewServiceError,
} from "@/lib/listening-review/service";

const REVIEW_PATH = "/admin/listening-review";
const MAX_FORM_PAYLOAD_LENGTH = 64 * 1024;
const IDEMPOTENCY_KEY = /^[\x21-\x7e]{1,128}$/;

type RedirectCode =
  | "CREATED"
  | "ASSIGNED"
  | "STARTED"
  | "CONTENT_SAVED"
  | "DELIVERY_SAVED"
  | "READY"
  | "FINALIZED"
  | "VOIDED"
  | "DIAGNOSTIC_COMPLETE"
  | "INVALID"
  | "DENIED"
  | "CONFLICT"
  | "UNAVAILABLE";

const REVIEW_SUBMISSION_FAILURE_MESSAGES = {
  INVALID: "Dữ liệu duyệt không hợp lệ.",
  DENIED: "Không có quyền thực hiện thao tác này.",
  CONFLICT: "Phiên duyệt đã thay đổi. Vui lòng tải lại.",
  UNAVAILABLE: "Không thể xử lý yêu cầu duyệt.",
} as const;

export type ReviewSubmissionFailureCode = keyof typeof REVIEW_SUBMISSION_FAILURE_MESSAGES;
export type ReviewSubmissionActionResult = {
  [Code in ReviewSubmissionFailureCode]: {
    kind: "FAILURE";
    code: Code;
    message: (typeof REVIEW_SUBMISSION_FAILURE_MESSAGES)[Code];
  };
}[ReviewSubmissionFailureCode];

const FLASH_MESSAGES: Readonly<Record<RedirectCode, string>> = {
  CREATED: "Đã tạo phiên duyệt Listening.",
  ASSIGNED: "Đã phân công người duyệt.",
  STARTED: "Đã bắt đầu phiên duyệt.",
  CONTENT_SAVED: "Đã lưu quyết định nội dung.",
  DELIVERY_SAVED: "Đã lưu kiểm tra phân phối.",
  READY: "Phiên đã sẵn sàng để ký duyệt.",
  FINALIZED: "Đã hoàn tất phiên duyệt.",
  VOIDED: "Đã hủy phiên duyệt.",
  DIAGNOSTIC_COMPLETE: "Đã chạy kiểm tra nguồn phiên duyệt.",
  INVALID: REVIEW_SUBMISSION_FAILURE_MESSAGES.INVALID,
  DENIED: REVIEW_SUBMISSION_FAILURE_MESSAGES.DENIED,
  CONFLICT: REVIEW_SUBMISSION_FAILURE_MESSAGES.CONFLICT,
  UNAVAILABLE: REVIEW_SUBMISSION_FAILURE_MESSAGES.UNAVAILABLE,
};

class ListeningReviewActionInputError extends Error {}

function redirectWithFlash(code: RedirectCode, sessionId?: string): never {
  const path = sessionId && sessionId.length <= 128
    ? `${REVIEW_PATH}/${encodeURIComponent(sessionId)}`
    : REVIEW_PATH;
  redirect(`${path}?${code === "INVALID" || code === "DENIED" || code === "CONFLICT" || code === "UNAVAILABLE" ? "error" : "message"}=${encodeURIComponent(FLASH_MESSAGES[code])}`);
}

function parseFormPayload(formData: FormData): unknown {
  const raw = formData.get("payload");
  if (typeof raw !== "string" || raw.length < 2 || raw.length > MAX_FORM_PAYLOAD_LENGTH) throw new ListeningReviewActionInputError();
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ListeningReviewActionInputError();
  }
}

function parseCommand<T>(formData: FormData, parser: (input: unknown) => T): T {
  try {
    return parser(parseFormPayload(formData));
  } catch {
    redirectWithFlash("INVALID");
  }
}

function submissionFailure(code: ReviewSubmissionFailureCode): ReviewSubmissionActionResult {
  return { kind: "FAILURE", code, message: REVIEW_SUBMISSION_FAILURE_MESSAGES[code] } as ReviewSubmissionActionResult;
}

function serviceSubmissionFailure(error: ListeningReviewServiceError): ReviewSubmissionActionResult {
  const code = redirectCode(error);
  if (code === "DENIED" || code === "CONFLICT" || code === "UNAVAILABLE") return submissionFailure(code);
  return submissionFailure("INVALID");
}

function parseSubmissionCommand<T>(
  formData: FormData,
  parser: (input: unknown) => T,
): T | ReviewSubmissionActionResult {
  try {
    return parser(parseFormPayload(formData));
  } catch {
    return submissionFailure("INVALID");
  }
}

/** Submission keys are created by the desk draft and must never be invented on the server. */
function requireSuppliedIdempotency(command: { idempotencyKey: string }): void {
  if (!IDEMPOTENCY_KEY.test(command.idempotencyKey)) redirectWithFlash("INVALID");
}

function redirectCode(error: unknown): RedirectCode {
  if (error instanceof ListeningReviewServiceError) {
    if (error.code === "AUTHORIZATION_DENIED" || error.code === "ASSIGNMENT_DENIED" || error.code === "REVIEWER_NOT_ASSIGNED") return "DENIED";
    if (error.code === "VERSION_CONFLICT" || error.code === "IDEMPOTENCY_CONFLICT" || error.code === "SNAPSHOT_STALE") return "CONFLICT";
    if (error.code === "SESSION_UNAVAILABLE" || error.code === "SNAPSHOT_UNAVAILABLE" || error.code === "DEPENDENCY_FAILURE") return "UNAVAILABLE";
  }
  return "INVALID";
}

function revalidateSession(sessionId: string): void {
  revalidatePath(REVIEW_PATH);
  revalidatePath(`${REVIEW_PATH}/${sessionId}`);
}

export async function createListeningReviewSessionAction(formData: FormData): Promise<void> {
  const diagnostics = createListeningCreateDiagnostics({ defer: true });
  diagnostics.emit("SERVER_ACTION_ENTRY", true);
  const user = await diagnostics.run("ADMIN_AUTHORIZATION", async () => {
    requireListeningReviewFeature();
    return requireAdmin();
  }).catch((error) => {
    diagnostics.bindCorrelation(undefined);
    diagnostics.emit("RETURNED_RESULT", false, error);
    throw error;
  });
  // Preserve the original guard-before-body-read order, including diagnostic metadata.
  diagnostics.bindCorrelation(formData.get("diagnosticCorrelationId"));
  const parsed = await diagnostics.run("INPUT_VALIDATION", async () => {
    const command = parseCommand(formData, parseCreateSessionInput);
    requireSuppliedIdempotency(command);
    return command;
  }).catch((error) => {
    diagnostics.emit("RETURNED_RESULT", false, error);
    throw error;
  });
  let result: { sessionId: string };
  try {
    result = await createListeningReviewService().createSession({ actorUserId: user.id, ...parsed }, diagnostics);
  } catch (error) {
    diagnostics.emit("RETURNED_RESULT", false, error);
    redirectWithFlash(redirectCode(error));
  }
  try {
    revalidateSession(result.sessionId);
  } catch (error) {
    diagnostics.emit("RETURNED_RESULT", false, error);
    throw error;
  }
  diagnostics.emit("RETURNED_RESULT", true);
  redirectWithFlash("CREATED", result.sessionId);
}

/** Temporary, admin-only, read-only probe. It deliberately does not accept form data. */
export async function diagnoseListeningSnapshotProvenanceAction(): Promise<void> {
  const diagnostics = createListeningCreateDiagnostics();
  requireListeningReviewFeature();
  await requireAdmin();
  try {
    await diagnoseCanonicalListeningSnapshotProvenance({ diagnostics });
  } catch {
    redirectWithFlash("UNAVAILABLE");
  }
  redirectWithFlash("DIAGNOSTIC_COMPLETE");
}

export async function assignListeningReviewerAction(formData: FormData): Promise<void> {
  requireListeningReviewFeature();
  const user = await requireAdmin();
  const parsed = parseCommand(formData, parseAssignmentInput);
  requireSuppliedIdempotency(parsed);
  try {
    await createListeningReviewService().assignReviewer({ actorUserId: user.id, ...parsed });
  } catch (error) {
    redirectWithFlash(redirectCode(error), parsed.sessionId);
  }
  revalidateSession(parsed.sessionId);
  redirectWithFlash("ASSIGNED", parsed.sessionId);
}

export async function startListeningReviewSessionAction(formData: FormData): Promise<void> {
  await transitionAction(formData, "START", "STARTED");
}

export async function submitContentReviewAction(formData: FormData): Promise<ReviewSubmissionActionResult> {
  requireListeningReviewFeature();
  const user = await requireAdmin();
  const parsed = parseSubmissionCommand(formData, parseQuestionReviewInput);
  if ("kind" in parsed) return parsed;
  if (!IDEMPOTENCY_KEY.test(parsed.idempotencyKey)) return submissionFailure("INVALID");
  try {
    await createListeningReviewService().submitQuestionReview({ actorUserId: user.id, ...parsed });
  } catch (error) {
    if (error instanceof ListeningReviewServiceError) return serviceSubmissionFailure(error);
    throw error;
  }
  revalidateSession(parsed.sessionId);
  redirectWithFlash("CONTENT_SAVED", parsed.sessionId);
}

export async function submitDeliveryCheckAction(formData: FormData): Promise<ReviewSubmissionActionResult> {
  requireListeningReviewFeature();
  const user = await requireAdmin();
  const parsed = parseSubmissionCommand(formData, parseDeliveryCheckInput);
  if ("kind" in parsed) return parsed;
  if (!IDEMPOTENCY_KEY.test(parsed.idempotencyKey)) return submissionFailure("INVALID");
  try {
    await createListeningReviewService().submitDeliveryCheck({ actorUserId: user.id, ...parsed });
  } catch (error) {
    if (error instanceof ListeningReviewServiceError) return serviceSubmissionFailure(error);
    throw error;
  }
  revalidateSession(parsed.sessionId);
  redirectWithFlash("DELIVERY_SAVED", parsed.sessionId);
}

export async function advanceListeningReviewSessionAction(formData: FormData): Promise<void> {
  await transitionAction(formData, "READY_FOR_SIGN_OFF", "READY");
}

export async function finalizeListeningReviewSessionAction(formData: FormData): Promise<void> {
  await transitionAction(formData, "FINALIZED", "FINALIZED");
}

export async function voidListeningReviewSessionAction(formData: FormData): Promise<void> {
  await transitionAction(formData, "VOID", "VOIDED");
}

async function transitionAction(
  formData: FormData,
  expectedAction: "START" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID",
  success: Extract<RedirectCode, "STARTED" | "READY" | "FINALIZED" | "VOIDED">,
): Promise<void> {
  requireListeningReviewFeature();
  const user = await requireAdmin();
  const parsed = parseCommand(formData, parseTransitionInput);
  requireSuppliedIdempotency(parsed);
  if (parsed.action !== expectedAction) redirectWithFlash("INVALID", parsed.sessionId);
  try {
    await createListeningReviewService().transitionSession({ actorUserId: user.id, ...parsed });
  } catch (error) {
    redirectWithFlash(redirectCode(error), parsed.sessionId);
  }
  revalidateSession(parsed.sessionId);
  redirectWithFlash(success, parsed.sessionId);
}
