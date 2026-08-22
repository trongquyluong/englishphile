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
    code = "DEPENDENCY_FAILURE";
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

import {
  createListeningReviewSessionAction,
  finalizeListeningReviewSessionAction,
  startListeningReviewSessionAction,
  submitContentReviewAction,
  submitDeliveryCheckAction,
  voidListeningReviewSessionAction,
} from "@/app/admin/listening-review/actions";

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
    startListeningReviewSessionAction,
    submitContentReviewAction,
    submitDeliveryCheckAction,
    finalizeListeningReviewSessionAction,
    voidListeningReviewSessionAction,
  ])("runs the feature guard before authentication or FormData reads", async (action) => {
    mocks.requireFeature.mockImplementationOnce(() => { throw new Error("feature-off"); });
    const formData = { get: vi.fn(() => { throw new Error("body-read"); }) } as unknown as FormData;

    await expect(action(formData)).rejects.toThrow("feature-off");
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
    expect(formData.get).not.toHaveBeenCalled();
  });

  it.each([
    createListeningReviewSessionAction,
    startListeningReviewSessionAction,
    submitContentReviewAction,
    submitDeliveryCheckAction,
    finalizeListeningReviewSessionAction,
    voidListeningReviewSessionAction,
  ])("authenticates before FormData reads", async (action) => {
    mocks.requireAdmin.mockRejectedValueOnce(new Error("auth-denied"));
    const formData = { get: vi.fn(() => { throw new Error("body-read"); }) } as unknown as FormData;

    await expect(action(formData)).rejects.toThrow("auth-denied");
    expect(formData.get).not.toHaveBeenCalled();
  });

  it("rejects a forged actor before the content-review service boundary", async () => {
    const formData = new FormData();
    formData.set("payload", JSON.stringify({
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
      idempotencyKey: "key-a",
      actorUserId: "forged-admin",
    }));

    await expect(submitContentReviewAction(formData)).rejects.toThrow("REDIRECT");
    expect(mocks.service.submitQuestionReview).not.toHaveBeenCalled();
    expect(mocks.redirect).toHaveBeenCalledWith(expect.stringContaining("D%E1%BB%AF%20li%E1%BB%87u%20duy%E1%BB%87t%20kh%C3%B4ng%20h%E1%BB%A3p%20l%E1%BB%87"));
  });
});
