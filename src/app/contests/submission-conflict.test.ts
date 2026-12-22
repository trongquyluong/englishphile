import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  conflict: class ContestSubmissionConflict extends Error { constructor() { super("Lượt làm đang thay đổi. Vui lòng tải lại để kiểm tra kết quả trước khi nộp lại."); } },
  submit: vi.fn(),
  redirect: vi.fn((url: string) => { throw new Error(`redirect:${url}`); }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "u" }), isContentAdminUser: () => false }));
vi.mock("@/lib/contests", () => ({
  ContestAttemptUnavailable: class extends Error {},
  ContestSnapshotUnavailable: class extends Error {},
  ContestSubmissionConflict: mocks.conflict,
  findContestByIdOrSlug: async () => ({ id: "c", slug: "contest", problems: [], sections: [] }),
  createContestAttempt: vi.fn(), getContestAvailability: vi.fn(), submitContestAttempt: mocks.submit,
}));
vi.mock("@/lib/security/access-grant", () => ({ authorizeContestAccess: vi.fn(), getContestAttemptAccess: async () => ({}) }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: async () => ({ status: "allowed" }), RATE_LIMITS: { CONTEST_SUBMIT: () => ({}) } }));
import { submitContestAction } from "@/app/contests/actions";

describe("contest submission conflict handling", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns a retryable Vietnamese message without submitting a second time", async () => {
    mocks.submit.mockRejectedValueOnce(new mocks.conflict());
    const form = new FormData();
    form.set("contestId", "c"); form.set("attemptId", "a");
    await expect(submitContestAction(form)).rejects.toThrow("redirect:");
    expect(mocks.submit).toHaveBeenCalledOnce();
    expect(decodeURIComponent(mocks.redirect.mock.calls[0][0])).toContain("Vui lòng tải lại");
  });

  it("does not swallow other errors", async () => {
    const error = new Error("unexpected");
    mocks.submit.mockRejectedValueOnce(error);
    const form = new FormData(); form.set("contestId", "c"); form.set("attemptId", "a");
    await expect(submitContestAction(form)).rejects.toBe(error);
  });
});
