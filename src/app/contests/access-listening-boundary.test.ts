import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ contest: vi.fn(), authorize: vi.fn(), limit: vi.fn(), redirect: vi.fn((url: string) => { throw new Error(`redirect:${url}`); }) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "u1" }), isContentAdminUser: () => false }));
vi.mock("@/lib/contests", () => ({ findContestByIdOrSlug: mocks.contest, createContestAttempt: vi.fn(), getContestAvailability: vi.fn(), submitContestAttempt: vi.fn() }));
vi.mock("@/lib/security/access-grant", () => ({ authorizeContestAccess: mocks.authorize, getContestAccessGrantIdFromCookie: vi.fn() }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: mocks.limit, RATE_LIMITS: { CONTEST_ACCESS_CODE: () => ({}) } }));
import { submitAccessCodeAction } from "@/app/contests/actions";

describe("private contest access preflight", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.limit.mockResolvedValue({ status: "allowed" }); mocks.contest.mockResolvedValue(null); });
  it("rejects an unavailable contest before attempting grant creation", async () => {
    const form = new FormData(); form.set("contestId", "c1"); form.set("accessCode", "synthetic");
    await expect(submitAccessCodeAction(form)).rejects.toThrow("redirect:");
    expect(mocks.limit).toHaveBeenCalledOnce(); expect(mocks.contest).toHaveBeenCalledOnce(); expect(mocks.authorize).not.toHaveBeenCalled();
  });
});
