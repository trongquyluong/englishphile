import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((path: string): never => { throw new Error(`REDIRECT:${path}`); }),
  setSession: vi.fn(),
  findUnique: vi.fn(),
  admission: vi.fn(),
  verify: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/request-context", () => ({ getAuthRequestSourceKey: async () => "test-source" }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/session", () => ({ setSession: mocks.setSession, clearSession: vi.fn() }));
vi.mock("@/lib/auth/password", () => ({ verifyLoginPasswordAsync: mocks.verify, withPasswordWorkSlot: (work: () => unknown) => work() }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique } } }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: async () => ({ status: "allowed" }),
  reserveRateLimits: mocks.admission,
  RATE_LIMITS: { SIGN_IN_SOURCE: () => ({}), SIGN_IN_GLOBAL: {}, SIGN_IN_SOURCE_ACCOUNT: () => ({}) } }));

import { signInAction, signUpAction } from "./actions";
import ForgotPasswordPage from "./forgot-password/page";
import SignInPage from "./sign-in/page";
import SignUpPage from "./sign-up/page";

function form(next?: string) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ email: "learner@example.test", password: "password123" })) data.set(key, value);
  if (next !== undefined) data.set("next", next);
  return data;
}

describe("authentication return destination and sign-in/sign-up UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.admission.mockResolvedValue({ status: "allowed" });
    mocks.verify.mockResolvedValue(true);
    mocks.findUnique.mockResolvedValue({ id: "learner", passwordHash: "hash", sessionVersion: 3 });
  });

  it("returns to a requested internal deep link after sign-in and binds the cookie to the verified sessionVersion", async () => {
    await expect(signInAction(form("/diagnostic/start?from=gym"))).rejects.toThrow("REDIRECT:/diagnostic/start?from=gym");
    expect(mocks.setSession).toHaveBeenCalledWith("learner", 3);
  });

  it("does no account lookup or password verification once source admission denies the request", async () => {
    mocks.admission.mockResolvedValueOnce({ status: "rate-limited" });
    await expect(signInAction(form())).rejects.toThrow("REDIRECT:/auth/sign-in?error=");
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.verify).not.toHaveBeenCalled();
  });

  it("blocks legacy direct signUpAction and redirects to email-first verification preserving next", async () => {
    await expect(signUpAction(form("/gym"))).rejects.toThrow(/REDIRECT:\/auth\/sign-up\?next=%2Fgym&error=/);
    expect(mocks.setSession).not.toHaveBeenCalled();
  });

  it.each([undefined, "https://evil.example/", "//evil.example/", "/\\evil.example/", "/%2f%2fevil.example/", "/..//evil.example", "/%2e%2e//evil.example"])(
    "uses the dashboard fallback for an unsafe destination %s",
    async (next) => {
      await expect(signInAction(form(next))).rejects.toThrow("REDIRECT:/dashboard");
    },
  );

  it("preserves the destination through the sign-in form, signup link, and shows forgot-password link and safe notices", async () => {
    const html = renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve({ next: "/diagnostic", notice: "verified" }) }));
    expect(html).toContain('name="next" value="/diagnostic"');
    expect(html).toContain('href="/auth/sign-up?next=%2Fdiagnostic"');
    expect(html).toContain('href="/auth/forgot-password"');
    expect(html).toContain("Quên mật khẩu?");
    expect(html).toContain("Email đã được xác minh và tài khoản đã sẵn sàng.");

    const untrustedNoticeHtml = renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve({ notice: "UNTRUSTED_XSS_SENTINEL" }) }));
    expect(untrustedNoticeHtml).not.toContain("UNTRUSTED_XSS_SENTINEL");
  });

  it("renders email-first signup without pre-set password or profile inputs", async () => {
    const html = renderToStaticMarkup(await SignUpPage({ searchParams: Promise.resolve({ next: "/gym" }) }));
    expect(html).toContain("Gửi liên kết xác minh");
    expect(html).toContain('href="/auth/sign-in?next=%2Fgym"');
    expect(html).not.toContain('name="password"');
    expect(html).not.toContain('name="confirmPassword"');
  });

  it("pauses sign-up and forgot-password UI when AUTH_EMAIL_FLOWS_ENABLED=0 while keeping sign-in available", async () => {
    vi.stubEnv("AUTH_EMAIL_FLOWS_ENABLED", "0");
    try {
      const signUpHtml = renderToStaticMarkup(await SignUpPage({ searchParams: Promise.resolve({}) }));
      const forgotHtml = renderToStaticMarkup(ForgotPasswordPage());
      const signInHtml = renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve({}) }));

      expect(signUpHtml).toContain("Đăng ký tạm ngưng");
      expect(signUpHtml).toContain("Tài khoản hiện có vẫn đăng nhập bình thường.");
      expect(forgotHtml).toContain("Quên mật khẩu tạm ngưng");
      expect(signInHtml).toContain("Đăng nhập");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("retains the destination after a sign-in validation failure", async () => {
    const data = form("/diagnostic");
    data.set("email", "");
    await expect(signInAction(data)).rejects.toThrow(/REDIRECT:\/auth\/sign-in\?next=%2Fdiagnostic&error=/);
  });
});
