import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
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
  diagnoseSnapshotProvenance: vi.fn(),
}));
const componentHooks = vi.hoisted(() => ({ cursor: 0, values: [] as unknown[], id: 0 }));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useId: () => `action-compat-${componentHooks.id++}`,
    useState: <T,>(initial: T | (() => T)) => {
      const index = componentHooks.cursor++;
      if (!(index in componentHooks.values)) {
        componentHooks.values[index] = typeof initial === "function" ? (initial as () => T)() : initial;
      }
      const setValue = (next: T | ((previous: T) => T)) => {
        const previous = componentHooks.values[index] as T;
        componentHooks.values[index] = typeof next === "function"
          ? (next as (value: T) => T)(previous)
          : next;
      };
      return [componentHooks.values[index] as T, setValue] as const;
    },
  };
});

vi.mock("@/lib/listening-review/feature", () => ({ requireListeningReviewFeature: mocks.requireFeature }));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/listening-review/service", () => ({
  createListeningReviewService: mocks.createService,
  ListeningReviewServiceError: class ListeningReviewServiceError extends Error {
    constructor(readonly code: string) { super(code); }
  },
}));
vi.mock("@/lib/listening-review/snapshot", () => ({
  diagnoseCanonicalListeningSnapshotProvenance: mocks.diagnoseSnapshotProvenance,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  advanceListeningReviewSessionAction,
  assignListeningReviewerAction,
  createListeningReviewSessionAction,
  diagnoseListeningSnapshotProvenanceAction,
  finalizeListeningReviewSessionAction,
  startListeningReviewSessionAction,
  submitContentReviewAction,
  submitDeliveryCheckAction,
  voidListeningReviewSessionAction,
} from "@/app/admin/listening-review/actions";
import { ContentReviewPanel } from "@/components/admin/listening-review/ContentReviewPanel";
import { DeliveryReviewPanel } from "@/components/admin/listening-review/DeliveryReviewPanel";
import type { ReviewDraft } from "@/components/admin/listening-review/EvidencePanel";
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

function elements(
  node: ReactNode,
  predicate: (element: ReactElement<Record<string, unknown>>) => boolean,
): Array<ReactElement<Record<string, unknown>>> {
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  return [
    ...(predicate(node) ? [node] : []),
    ...Children.toArray(node.props.children as ReactNode).flatMap((child) => elements(child, predicate)),
  ];
}

function one(node: ReactNode, predicate: (element: ReactElement<Record<string, unknown>>) => boolean) {
  const matches = elements(node, predicate);
  expect(matches).toHaveLength(1);
  return matches[0];
}

function renderCompatibleContentPanel(draft: ReviewDraft): ReactNode {
  componentHooks.cursor = 0;
  componentHooks.id = 0;
  return ContentReviewPanel({
    sessionId: "session-a",
    expectedVersion: 1,
    mutable: true,
    revisions: [],
    question: {
      questionId: "question-a",
      questionHash: "a".repeat(64),
      type: "LISTENING_MCQ",
      assetRef: "/media/listening/review.mp3",
      prompt: "Câu hỏi kiểm tra action thật",
      transcript: "Bản chép lời kiểm tra",
      explanation: "Giải thích kiểm tra",
      options: [{ id: "A", text: "Phương án A" }, { id: "B", text: "Phương án B" }],
      answer: { kind: "MCQ", correctOptionId: "B" },
    },
    draft,
    updateDraft: vi.fn(),
    submitAction: submitContentReviewAction,
  });
}

function renderCompatibleDeliveryPanel(draft: ReviewDraft): ReactNode {
  componentHooks.cursor = 0;
  componentHooks.id = 0;
  const source = {
    snapshot: {
      contractVersion: 1 as const,
      packId: "phase2-listening-pilot-001" as const,
      gitCommitSha: "a".repeat(40),
      packHash: "b".repeat(64),
      questions: [{
        questionId: "phase2-listening-pilot-001:question-a",
        problemSlug: "phase2-listening-pilot-001",
        orderIndex: 0,
        type: "LISTENING_MCQ" as const,
        assetRef: "/media/listening/phase2-listening-pilot-001/asset-01.mp3",
        questionHash: "c".repeat(64),
      }],
    },
    cells: REPRESENTATIVE_DELIVERY_CELLS.map(({ cellKey, assetId, questionType, flow }) => ({
      cellKey, assetId, questionType, flow,
    })),
  };
  return DeliveryReviewPanel({
    sessionId: "session-a",
    expectedVersion: 1,
    mutable: true,
    revisions: [],
    source,
    cell: source.cells[0],
    draft,
    updateDraft: vi.fn(),
    submitAction: submitDeliveryCheckAction,
  });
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
    componentHooks.cursor = 0;
    componentHooks.values.length = 0;
    componentHooks.id = 0;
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

  it("runs the temporary provenance diagnostic behind the guards without a review-service call, revalidation, or write", async () => {
    mocks.diagnoseSnapshotProvenance.mockResolvedValueOnce(undefined);

    await expect(diagnoseListeningSnapshotProvenanceAction()).rejects.toThrow("REDIRECT");

    expect(mocks.requireFeature).toHaveBeenCalledTimes(1);
    expect(mocks.requireAdmin).toHaveBeenCalledTimes(1);
    expect(mocks.diagnoseSnapshotProvenance).toHaveBeenCalledTimes(1);
    expectNoServiceBoundaryUse();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect(undefined, "message", "Đã chạy kiểm tra nguồn phiên duyệt."));
  });

  it("runs the feature and admin guards before the temporary provenance diagnostic", async () => {
    mocks.requireFeature.mockImplementationOnce(() => { throw new Error("feature-off"); });

    await expect(diagnoseListeningSnapshotProvenanceAction()).rejects.toThrow("feature-off");
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
    expect(mocks.diagnoseSnapshotProvenance).not.toHaveBeenCalled();
    expectNoServiceBoundaryUse();

    vi.clearAllMocks();
    mocks.requireAdmin.mockRejectedValueOnce(new Error("auth-denied"));
    await expect(diagnoseListeningSnapshotProvenanceAction()).rejects.toThrow("auth-denied");
    expect(mocks.diagnoseSnapshotProvenance).not.toHaveBeenCalled();
    expectNoServiceBoundaryUse();
  });

  it("returns the generic unavailable flash when the temporary provenance diagnostic fails without using a review-service boundary", async () => {
    mocks.diagnoseSnapshotProvenance.mockRejectedValueOnce(new Error("private-candidate"));

    await expect(diagnoseListeningSnapshotProvenanceAction()).rejects.toThrow("REDIRECT");

    expectNoServiceBoundaryUse();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect(undefined, "error", "Không thể xử lý yêu cầu duyệt."));
  });

  it("shares a safe browser correlation without persisting it in the command or exposing the generic failure", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const correlationId = "12345678-1234-4123-8123-123456789abc";
    const form = formData({ idempotencyKey: "private-key" });
    form.set("diagnosticCorrelationId", correlationId);
    mocks.service.createSession.mockRejectedValue(new ListeningReviewServiceError("DEPENDENCY_FAILURE"));
    await expect(createListeningReviewSessionAction(form)).rejects.toThrow("REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(expectedRedirect(undefined, "error", "Không thể xử lý yêu cầu duyệt."));
    const entries = log.mock.calls.map(([line]) => JSON.parse(line as string));
    expect(entries.map((entry) => entry.stage)).toEqual([
      "SERVER_ACTION_ENTRY", "ADMIN_AUTHORIZATION", "INPUT_VALIDATION", "RETURNED_RESULT",
    ]);
    expect(entries.every((entry) => entry.correlationId === correlationId)).toBe(true);
    expect(entries.at(-1)?.success).toBe(false);
    expect(JSON.stringify(entries)).not.toContain("private-key");
    expect(JSON.stringify(entries)).not.toContain("admin-a");
    expect(mocks.service.createSession.mock.calls[0][0]).toEqual({ actorUserId: "admin-a", idempotencyKey: "private-key" });
    expect(mocks.service.createSession.mock.calls[0][1].correlationId).toBe(correlationId);
    vi.unstubAllEnvs();
  });

  it("records validation rejection and the returned error without logging invalid payload contents", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      await expect(createListeningReviewSessionAction(formData({ idempotencyKey: "private-key", email: "private-person@example.com" }))).rejects.toThrow("REDIRECT");
      const entries = log.mock.calls.map(([line]) => JSON.parse(line as string));
      expect(entries.filter((entry) => !entry.success).map((entry) => entry.stage)).toEqual(["INPUT_VALIDATION", "RETURNED_RESULT"]);
      expect(JSON.stringify(entries)).not.toContain("private-person@example.com");
      expect(JSON.stringify(entries)).not.toContain("private-key");
      expect(mocks.service.createSession).not.toHaveBeenCalled();
    } finally { log.mockRestore(); vi.unstubAllEnvs(); }
  });

  it("reports a returned failure when post-commit revalidation throws instead of claiming create success", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = new Error("private-session-path@example.com");
    mocks.service.createSession.mockResolvedValue({ sessionId: "private-session-id" });
    mocks.revalidatePath.mockImplementationOnce(() => { throw error; });
    try {
      await expect(createListeningReviewSessionAction(formData({ idempotencyKey: "private-key" }))).rejects.toBe(error);
      const entries = log.mock.calls.map(([line]) => JSON.parse(line as string));
      expect(entries.filter((entry) => entry.stage === "RETURNED_RESULT")).toEqual([
        expect.objectContaining({ stage: "RETURNED_RESULT", success: false, errorClass: "Error" }),
      ]);
      expect(JSON.stringify(entries)).not.toContain("private-session-id");
      expect(JSON.stringify(entries)).not.toContain(error.message);
      expect(mocks.redirect).not.toHaveBeenCalled();
    } finally { log.mockRestore(); vi.unstubAllEnvs(); }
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

  it("returns a bounded invalid result for a forged actor before the content-review service boundary", async () => {
    const form = formData({ ...contentPayload, actorUserId: "forged-admin" });

    await expect(submitContentReviewAction(form)).resolves.toEqual({ kind: "FAILURE", code: "INVALID", message: "Dữ liệu duyệt không hợp lệ." });
    expect(mocks.service.submitQuestionReview).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it.each(["role", "questionHash", "revision"])("rejects a forged content %s before service", async (field) => {
    const forged = { ...contentPayload, [field]: field === "role" ? "DELIVERY_REVIEWER" : "forged" };
    await expect(submitContentReviewAction(formData(forged))).resolves.toEqual({ kind: "FAILURE", code: "INVALID", message: "Dữ liệu duyệt không hợp lệ." });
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
    expect(mocks.service.createSession).toHaveBeenCalledWith(
      { actorUserId: "admin-a", idempotencyKey: "key-create" }, expect.objectContaining({ correlationId: expect.any(String) }),
    );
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

  it.each([
    [submitContentReviewAction, { malformed: true }],
    [submitDeliveryCheckAction, { malformed: true }],
  ])("returns a finite serializable invalid result for controlled parser failure", async (action, payload) => {
    await expect(action(formData(payload))).resolves.toEqual({
      kind: "FAILURE",
      code: "INVALID",
      message: "Dữ liệu duyệt không hợp lệ.",
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expectNoServiceBoundaryUse();
  });

  it.each([
    [submitContentReviewAction, "submitQuestionReview"],
    [submitDeliveryCheckAction, "submitDeliveryCheck"],
  ] as const)("returns a bounded conflict result for a controlled domain failure", async (action, method) => {
    mocks.service[method].mockRejectedValueOnce(new ListeningReviewServiceError("VERSION_CONFLICT"));
    const payload = method === "submitQuestionReview" ? contentPayload : deliveryPayload;

    await expect(action(formData(payload))).resolves.toEqual({
      kind: "FAILURE",
      code: "CONFLICT",
      message: "Phiên duyệt đã thay đổi. Vui lòng tải lại.",
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("renders a controlled failure returned by the real action and preserves the retry payload", async () => {
    const draft: ReviewDraft = {
      result: "NEEDS_CHANGES",
      checklist: contentPayload.checklist,
      note: "Giữ nguyên ghi chú khi thử lại",
      verifiedUploadIds: ["upload-a"],
      reviewIdempotencyKey: "real-action-review-key",
      uploadIdempotencyKey: "real-action-upload-key",
      dirty: true,
    };
    mocks.service.submitQuestionReview.mockRejectedValueOnce(new ListeningReviewServiceError("VERSION_CONFLICT"));
    let tree = renderCompatibleContentPanel(draft);
    const form = one(tree, (element) => element.props["data-review-form"] === "QUESTION");
    const payloadValue = one(form, (element) => element.type === "input" && element.props.name === "payload").props.value as string;
    const submitted = new FormData();
    submitted.set("payload", payloadValue);

    await (form.props.action as (value: FormData) => Promise<void>)(submitted);
    tree = renderCompatibleContentPanel(draft);

    const failure = one(tree, (element) => element.props["data-submission-failure"] === "CONFLICT");
    expect(failure.props.role).toBe("alert");
    expect(failure.props.children).toBe("Phiên duyệt đã thay đổi. Vui lòng tải lại.");
    const retryPayload = JSON.parse(one(
      one(tree, (element) => element.props["data-review-form"] === "QUESTION"),
      (element) => element.type === "input" && element.props.name === "payload",
    ).props.value as string);
    expect(retryPayload).toEqual(expect.objectContaining({
      note: "Giữ nguyên ghi chú khi thử lại",
      idempotencyKey: "real-action-review-key",
      verifiedUploadIds: ["upload-a"],
    }));
    expect(draft.uploadIdempotencyKey).toBe("real-action-upload-key");
    expect(mocks.service.submitQuestionReview).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: "admin-a",
      idempotencyKey: "real-action-review-key",
    }));
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("renders a delivery failure returned by the real action without replacing retry keys", async () => {
    const draft: ReviewDraft = {
      result: "BLOCKED",
      checklist: deliveryPayload.checklist,
      note: "Giữ nguyên bằng chứng phân phối để thử lại",
      verifiedUploadIds: ["upload-a"],
      reviewIdempotencyKey: "real-delivery-review-key",
      uploadIdempotencyKey: "real-delivery-upload-key",
      dirty: true,
    };
    mocks.service.submitDeliveryCheck.mockRejectedValueOnce(new ListeningReviewServiceError("DEPENDENCY_FAILURE"));
    let tree = renderCompatibleDeliveryPanel(draft);
    const form = one(tree, (element) => element.props["data-review-form"] === "DELIVERY");
    const payloadValue = one(form, (element) => element.type === "input" && element.props.name === "payload").props.value as string;
    const submitted = new FormData();
    submitted.set("payload", payloadValue);

    await (form.props.action as (value: FormData) => Promise<void>)(submitted);
    tree = renderCompatibleDeliveryPanel(draft);

    const failure = one(tree, (element) => element.props["data-submission-failure"] === "UNAVAILABLE");
    expect(failure.props.role).toBe("alert");
    expect(failure.props.children).toBe("Không thể xử lý yêu cầu duyệt.");
    const retryPayload = JSON.parse(one(
      one(tree, (element) => element.props["data-review-form"] === "DELIVERY"),
      (element) => element.type === "input" && element.props.name === "payload",
    ).props.value as string);
    expect(retryPayload).toEqual(expect.objectContaining({
      note: "Giữ nguyên bằng chứng phân phối để thử lại",
      idempotencyKey: "real-delivery-review-key",
      verifiedUploadIds: ["upload-a"],
    }));
    expect(draft.uploadIdempotencyKey).toBe("real-delivery-upload-key");
    expect(mocks.service.submitDeliveryCheck).toHaveBeenCalledWith(expect.objectContaining({
      actorUserId: "admin-a",
      idempotencyKey: "real-delivery-review-key",
    }));
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it.each([
    [submitContentReviewAction, "submitQuestionReview"],
    [submitDeliveryCheckAction, "submitDeliveryCheck"],
  ] as const)("fails closed without returning raw unexpected submission errors", async (action, method) => {
    const unexpected = new Error("private-provider-or-runtime-value");
    mocks.service[method].mockRejectedValueOnce(unexpected);
    const payload = method === "submitQuestionReview" ? contentPayload : deliveryPayload;

    await expect(action(formData(payload))).rejects.toBe(unexpected);
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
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

  it("passes a cross-session upload ID unchanged and returns only the bounded invalid result", async () => {
    const payload = { ...contentPayload, verifiedUploadIds: ["upload-other-session"] };
    mocks.service.submitQuestionReview.mockRejectedValueOnce(new ListeningReviewServiceError("EVIDENCE_INVALID"));

    await expect(submitContentReviewAction(formData(payload))).resolves.toEqual({ kind: "FAILURE", code: "INVALID", message: "Dữ liệu duyệt không hợp lệ." });
    expect(mocks.service.submitQuestionReview).toHaveBeenCalledWith({ actorUserId: "admin-a", ...payload });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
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
