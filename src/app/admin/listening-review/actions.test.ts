import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireFeature: vi.fn(),
  requireAdmin: vi.fn(),
  service: {
    createSession: vi.fn(),
    assignReviewer: vi.fn(),
    transitionSession: vi.fn(),
    submitQuestionReview: vi.fn(),
    submitDeliveryCheck: vi.fn(),
  },
  createService: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("@/lib/listening-review/feature", () => ({ requireListeningReviewFeature: mocks.requireFeature }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/listening-review/service", () => ({
  createListeningReviewService: mocks.createService,
  ListeningReviewServiceError: class ListeningReviewServiceError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  advanceListeningReviewSessionAction,
  assignListeningReviewerAction,
  createListeningReviewSessionAction,
  finalizeListeningReviewSessionAction,
  startListeningReviewSessionAction,
  submitContentReviewAction,
  submitDeliveryCheckAction,
  voidListeningReviewSessionAction,
} from "@/app/admin/listening-review/actions";
import { ListeningReviewServiceError } from "@/lib/listening-review/service";
import { REPRESENTATIVE_DELIVERY_CELLS } from "@/lib/listening-review/coverage";

function formData(payload: object): FormData {
  const form = new FormData();
  form.set("payload", JSON.stringify(payload));
  return form;
}

function expectedRedirect(sessionId: string | undefined, outcome: "message" | "error", message: string): string {
  const base = "/admin/listening-review";
  const destination = sessionId ? `${base}/${encodeURIComponent(sessionId)}` : base;
  return `${destination}?${outcome}=${encodeURIComponent(message)}`;
}

function expectNoServiceBoundaryUse(): void {
  expect(mocks.createService).not.toHaveBeenCalled();
  expect(mocks.service.createSession).not.toHaveBeenCalled();
  expect(mocks.service.assignReviewer).not.toHaveBeenCalled();
  expect(mocks.service.transitionSession).not.toHaveBeenCalled();
  expect(mocks.service.submitQuestionReview).not.toHaveBeenCalled();
  expect(mocks.service.submitDeliveryCheck).not.toHaveBeenCalled();
}

const contentPayload = {
  sessionId: "session-a",
  questionId: "question-a",
  result: "PASS",
  checklist: {
    LINGUISTICALLY_CORRECT: true,
    ANSWER_UNIQUELY_DEFENSIBLE: true,
    DISTRACTORS_OR_VARIANTS_BOUNDED: true,
    EXPLANATION_SUPPORTED_BY_AUDIO: true,
    DIFFICULTY_AND_NATURALNESS_REVIEWED: true,
  },
  note: null,
  verifiedUploadIds: ["upload-a"],
  expectedVersion: 1,
  idempotencyKey: "key-content",
};

const assignmentPayload = {
  sessionId: "session-a",
  role: "CONTENT_REVIEWER",
  reviewerUserId: "admin-b",
  reviewerCode: "CONTENT_01",
  expectedVersion: 1,
  idempotencyKey: "key-assignment",
};

const transitionPayload = (action: "START" | "READY_FOR_SIGN_OFF" | "FINALIZED" | "VOID") => ({
  sessionId: "session-a", action, expectedVersion: 1, idempotencyKey: `key-${action}`,
});

const deliveryPayload = {
  sessionId: "session-a",
  ...REPRESENTATIVE_DELIVERY_CELLS[0],
  result: "PASS",
  checklist: {
    USER_INITIATED_NO_AUTOPLAY: true,
    PLAYER_LABEL_ANNOUNCED: true,
    KEYBOARD_OR_TOUCH_OPERABLE: true,
    ANSWER_CONTROLS_AVAILABLE_WHEN_READY: true,
    RUNTIME_FAILURE_FAILS_CLOSED: true,
    TRANSCRIPT_HIDDEN_DURING_ATTEMPT: true,
    POST_SUBMISSION_TRANSCRIPT_BOUNDED: true,
    NO_PRIVATE_DISCLOSURE: true,
  },
  note: null,
  verifiedUploadIds: ["upload-a"],
  expectedVersion: 1,
  idempotencyKey: "key-delivery",
};

describe("Listening review Server Actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ id: "admin-a", role: "ADMIN" });
    mocks.createService.mockReturnValue(mocks.service);
    mocks.redirect.mockImplementation(() => { throw new Error("REDIRECT"); });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });
  it("exports the bounded session action", () => {
    expect(createListeningReviewSessionAction).toBeTypeOf("function");
  });

  it("exports the bounded content decision action", () => {
    expect(submitContentReviewAction).toBeTypeOf("function");
  });

  it.each([
    createListeningReviewSessionAction,
    assignListeningReviewerAction,
    startListeningReviewSessionAction,
    submitContentReviewAction,
    submitDeliveryCheckAction,
    advanceListeningReviewSessionAction,
    finalizeListeningReviewSessionAction,
    voidListeningReviewSessionAction,
  ])("runs the feature guard before authentication or FormData reads", async (action) => {
    mocks.requireFeature.mockImplementationOnce(() => { throw new Error("feature-off"); });
    const formData = { get: vi.fn(() => { throw new Error("body-read"); }) } as unknown as FormData;

    await expect(action(formData)).rejects.toThrow("feature-off");
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
    expect(formData.get).not.toHaveBeenCalled();
    expectNoServiceBoundaryUse();
  });

  it.each([
    createListeningReviewSessionAction,
    assignListeningReviewerAction,
    startListeningReviewSessionAction,
    submitContentReviewAction,
    submitDeliveryCheckAction,
    advanceListeningReviewSessionAction,
    finalizeListeningReviewSessionAction,
    voidListeningReviewSessionAction,
  ])("authenticates before FormData reads", async (action) => {
    mocks.requireAdmin.mockRejectedValueOnce(new Error("auth-denied"));
    const formData = { get: vi.fn(() => { throw new Error("body-read"); }) } as unknown as FormData;

    await expect(action(formData)).rejects.toThrow("auth-denied");
    expect(formData.get).not.toHaveBeenCalled();
    expectNoServiceBoundaryUse();
  });

  it("rejects a forged actor before the content-review service boundary", async () => {
    const form = formData({ ...contentPayload, actorUserId: "forged-admin" });

    await expect(submitContentReviewAction(form)).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitQuestionReview).not.toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect(undefined, "error", "Dữ liệu duyệt không hợp lệ."));
  });

  it.each(["role", "questionHash", "revision"])("rejects a forged content %s before service", async (field) => {
    const forged = { ...contentPayload, [field]: field === "role" ? "DELIVERY_REVIEWER" : "forged" };
    await expect(submitContentReviewAction(formData(forged))).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitQuestionReview).not.toHaveBeenCalled();
  });

  it("passes only the parsed assignment and authenticated actor to the service, then revalidates its bounded paths", async () => {
    mocks.service.assignReviewer.mockResolvedValueOnce(undefined);

    await expect(assignListeningReviewerAction(formData(assignmentPayload))).rejects.toThrow("REDIRECT");
    expect(mocks.service.assignReviewer).toHaveBeenCalledWith({ actorUserId: "admin-a", ...assignmentPayload });
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/admin/listening-review");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/admin/listening-review/session-a");
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect("session-a", "message", "Đã phân công người duyệt."));
  });

  it("revalidates the created session before its exact bounded redirect", async () => {
    mocks.service.createSession.mockResolvedValueOnce({ sessionId: "session-created" });

    await expect(createListeningReviewSessionAction(formData({ idempotencyKey: "key-create" }))).rejects.toThrow("REDIRECT");
    expect(mocks.service.createSession).toHaveBeenCalledWith({ actorUserId: "admin-a", idempotencyKey: "key-create" });
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/admin/listening-review");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/admin/listening-review/session-created");
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect("session-created", "message", "Đã tạo phiên duyệt Listening."));
  });

  it("passes parsed content and delivery decisions with verified upload IDs only", async () => {
    mocks.service.submitQuestionReview.mockResolvedValueOnce({ revision: 1 });
    await expect(submitContentReviewAction(formData(contentPayload))).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitQuestionReview).toHaveBeenCalledWith({ actorUserId: "admin-a", ...contentPayload });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/listening-review/session-a");

    mocks.revalidatePath.mockClear();
    mocks.redirect.mockClear();
    mocks.service.submitDeliveryCheck.mockResolvedValueOnce({ revision: 1 });
    await expect(submitDeliveryCheckAction(formData(deliveryPayload))).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitDeliveryCheck).toHaveBeenCalledWith({ actorUserId: "admin-a", ...deliveryPayload });
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/admin/listening-review");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/admin/listening-review/session-a");
  });

  it("does not let a forged transition action reach advance", async () => {
    await expect(advanceListeningReviewSessionAction(formData(transitionPayload("FINALIZED")))).rejects.toThrow("REDIRECT");
    expect(mocks.service.transitionSession).not.toHaveBeenCalled();
  });

  it.each([
    [startListeningReviewSessionAction, transitionPayload("START"), "Đã bắt đầu phiên duyệt."],
    [advanceListeningReviewSessionAction, transitionPayload("READY_FOR_SIGN_OFF"), "Phiên đã sẵn sàng để ký duyệt."],
    [finalizeListeningReviewSessionAction, transitionPayload("FINALIZED"), "Đã hoàn tất phiên duyệt."],
    [voidListeningReviewSessionAction, transitionPayload("VOID"), "Đã hủy phiên duyệt."],
  ])("passes a successful lifecycle transition through to revalidation and its exact redirect", async (action, payload, message) => {
    mocks.service.transitionSession.mockResolvedValueOnce(undefined);

    await expect(action(formData(payload))).rejects.toThrow("REDIRECT");
    expect(mocks.service.transitionSession).toHaveBeenCalledWith({ actorUserId: "admin-a", ...payload });
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(1, "/admin/listening-review");
    expect(mocks.revalidatePath).toHaveBeenNthCalledWith(2, "/admin/listening-review/session-a");
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect("session-a", "message", message));
  });

  it("preserves an exact duplicate idempotency key for service replay instead of inventing a conflict", async () => {
    mocks.service.submitQuestionReview.mockResolvedValue({ revision: 1 });
    const form = formData(contentPayload);

    await expect(submitContentReviewAction(form)).rejects.toThrow("REDIRECT");
    await expect(submitContentReviewAction(form)).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitQuestionReview).toHaveBeenNthCalledWith(1, { actorUserId: "admin-a", ...contentPayload });
    expect(mocks.service.submitQuestionReview).toHaveBeenNthCalledWith(2, { actorUserId: "admin-a", ...contentPayload });
    expect(mocks.redirect).toHaveBeenNthCalledWith(1, expectedRedirect("session-a", "message", "Đã lưu quyết định nội dung."));
    expect(mocks.redirect).toHaveBeenNthCalledWith(2, expectedRedirect("session-a", "message", "Đã lưu quyết định nội dung."));
  });

  it("passes a cross-session upload ID unchanged to the review service and exposes only the bounded invalid redirect", async () => {
    const payload = { ...contentPayload, verifiedUploadIds: ["upload-other-session"] };
    mocks.service.submitQuestionReview.mockRejectedValueOnce(new ListeningReviewServiceError("EVIDENCE_INVALID"));

    await expect(submitContentReviewAction(formData(payload))).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitQuestionReview).toHaveBeenCalledWith({ actorUserId: "admin-a", ...payload });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect("session-a", "error", "Dữ liệu duyệt không hợp lệ."));
  });

  it.each([
    ["stale expected version", "VERSION_CONFLICT", "Phiên duyệt đã thay đổi. Vui lòng tải lại."],
    ["duplicate idempotency", "IDEMPOTENCY_CONFLICT", "Phiên duyệt đã thay đổi. Vui lòng tải lại."],
    ["cross-session ID", "SESSION_UNAVAILABLE", "Không thể xử lý yêu cầu duyệt."],
    ["service failure", "DEPENDENCY_FAILURE", "Không thể xử lý yêu cầu duyệt."],
  ])("maps %s to a bounded Vietnamese redirect", async (_label, code, message) => {
    mocks.service.assignReviewer.mockRejectedValueOnce(new ListeningReviewServiceError(code as never));
    const payload = _label === "cross-session ID" ? { ...assignmentPayload, sessionId: "other-session" } : assignmentPayload;

    await expect(assignListeningReviewerAction(formData(payload))).rejects.toThrow("REDIRECT");
    expect(mocks.service.assignReviewer).toHaveBeenCalledTimes(1);
    const sessionId = _label === "cross-session ID" ? "other-session" : "session-a";
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect(sessionId, "error", message));
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
