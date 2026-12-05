import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  validateRequestOrigin: vi.fn(),
  getCurrentUser: vi.fn(),
  clearSession: vi.fn(),
  requestSignupVerification: vi.fn(),
  inspectAuthToken: vi.fn(),
  requestExistingAccountVerification: vi.fn(),
  requestPasswordReset: vi.fn(),
  completePasswordReset: vi.fn(),
  headersGet: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: async () => ({ get: mocks.headersGet }),
}));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.validateRequestOrigin,
  getOriginErrorMessage: () => "Yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: mocks.getCurrentUser,
  clearSession: mocks.clearSession,
}));
vi.mock("@/lib/auth/email-auth-service", () => ({
  requestSignupVerification: mocks.requestSignupVerification,
  inspectAuthToken: mocks.inspectAuthToken,
  requestExistingAccountVerification: mocks.requestExistingAccountVerification,
  requestPasswordReset: mocks.requestPasswordReset,
  completePasswordReset: mocks.completePasswordReset,
}));

import { POST as signupRequestPost } from "@/app/api/auth/sign-up/request/route";
import { POST as verifyInspectPost } from "@/app/api/auth/verify-email/inspect/route";
import { POST as requestExistingPost } from "@/app/api/auth/verify-email/request-existing/route";
import { POST as forgotPasswordPost } from "@/app/api/auth/forgot-password/route";
import { POST as resetCompletePost } from "@/app/api/auth/reset-password/complete/route";

function jsonReq(body: unknown) {
  return new Request("http://localhost:3000/api/auth/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("auth API route handlers security boundaries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.validateRequestOrigin.mockResolvedValue({ valid: true });
    mocks.headersGet.mockReturnValue("127.0.0.1");
  });

  it("rejects cross-origin requests with 403 and no-store/no-referrer headers", async () => {
    mocks.validateRequestOrigin.mockResolvedValueOnce({ valid: false });
    const res = await forgotPasswordPost(jsonReq({ email: "student@example.test" }));
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(mocks.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated requests to request-existing email verification with 401", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce(null);
    const res = await requestExistingPost(jsonReq({ currentPassword: "Password123!" }));
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(mocks.requestExistingAccountVerification).not.toHaveBeenCalled();
  });

  it("rejects malformed and oversized JSON payloads before calling auth services", async () => {
    const badJson = new Request("http://localhost:3000/api/auth/sign-up/request", {
      method: "POST",
      body: "{bad",
    });
    const res400 = await signupRequestPost(badJson);
    expect(res400.status).toBe(400);

    const oversized = new Request("http://localhost:3000/api/auth/sign-up/request", {
      method: "POST",
      body: JSON.stringify({ email: "a".repeat(20_000) }),
    });
    const res413 = await signupRequestPost(oversized);
    expect(res413.status).toBe(413);
    expect(mocks.requestSignupVerification).not.toHaveBeenCalled();
  });

  it("returns no-store and no-referrer on token inspection and never echoes raw token", async () => {
    mocks.inspectAuthToken.mockResolvedValueOnce({
      ok: true,
      valid: true,
      purpose: "SIGNUP_VERIFY",
      maskedEmail: "st***@example.test",
      next: "/gym",
    });
    const secretToken = "SUPER_SECRET_RAW_TOKEN_VALUE_1234567890";
    const res = await verifyInspectPost(jsonReq({ token: secretToken }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    const text = await res.text();
    expect(text).not.toContain(secretToken);
    expect(text).toContain("st***@example.test");
  });

  it("clears the browser session cookie when password reset completes", async () => {
    mocks.completePasswordReset.mockResolvedValueOnce({ ok: true, userId: "user-1" });
    const res = await resetCompletePost(
      jsonReq({ token: "valid-token", password: "NewPassword123!", confirmPassword: "NewPassword123!" }),
    );
    expect(res.status).toBe(200);
    expect(mocks.clearSession).toHaveBeenCalledTimes(1);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
  });
});
