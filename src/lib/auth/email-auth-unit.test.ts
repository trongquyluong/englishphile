import { describe, expect, it, vi } from "vitest";
import nextConfig from "../../../next.config";
import { filterAnalyticsEvent, isAnalyticsExcludedPath } from "@/lib/analytics/filter";
import { buildAuthActionLink, resolveCanonicalOrigin } from "@/lib/auth/canonical-origin";
import {
  isAuthEmailFlowsEnabled,
  isEligibleForSelfServicePasswordReset,
  isValidEmailFormat,
  maskEmail,
  normalizeEmail,
  validatePasswordPolicy,
} from "@/lib/auth/policy";
import { createResendTransport } from "@/lib/email/resend-transport";
import {
  renderExistingAccountVerificationEmail,
  renderPasswordChangedNoticeEmail,
  renderPasswordResetEmail,
  renderSignupVerificationEmail,
} from "@/lib/email/templates";

vi.mock("server-only", () => ({}));

describe("email normalization, format validation, and eligibility policy", () => {
  it("normalizes email consistently with login without stripping Gmail dots or +tags", () => {
    expect(normalizeEmail("  Minh.Anh+study@Gmail.com  ")).toBe("minh.anh+study@gmail.com");
    expect(normalizeEmail("a.b+1@gmail.com")).not.toBe(normalizeEmail("ab@gmail.com"));
  });

  it("validates practical email formats including dots and +tags and rejects malformed values", () => {
    expect(isValidEmailFormat("student.name+tag@gmail.com")).toBe(true);
    expect(isValidEmailFormat("a@b.vn")).toBe(true);
    for (const invalid of ["", "not-an-email", "a@b", "a..b@example.com", "a @example.com", "a@b.12", "@example.com"]) {
      expect(isValidEmailFormat(invalid)).toBe(false);
    }
  });

  it("enforces password policy and masks emails without exposing full local part", () => {
    expect(validatePasswordPolicy("short")).toBeTruthy();
    expect(validatePasswordPolicy("validpass123")).toBeNull();
    expect(validatePasswordPolicy("x".repeat(129))).toBeTruthy();
    expect(maskEmail("minhanh@example.com")).toBe("mi***@example.com");
    expect(maskEmail("a@example.com")).toBe("a***@example.com");
  });

  it("supports AUTH_EMAIL_FLOWS_ENABLED operational kill-switch", () => {
    expect(isAuthEmailFlowsEnabled({})).toBe(true);
    expect(isAuthEmailFlowsEnabled({ AUTH_EMAIL_FLOWS_ENABLED: "1" })).toBe(true);
    expect(isAuthEmailFlowsEnabled({ AUTH_EMAIL_FLOWS_ENABLED: "true" })).toBe(true);
    expect(isAuthEmailFlowsEnabled({ AUTH_EMAIL_FLOWS_ENABLED: "0" })).toBe(false);
    expect(isAuthEmailFlowsEnabled({ AUTH_EMAIL_FLOWS_ENABLED: "false" })).toBe(false);
    expect(isAuthEmailFlowsEnabled({ AUTH_EMAIL_FLOWS_ENABLED: "OFF" })).toBe(false);
  });

  it("allows self-service password reset only for verified non-owner STUDENT accounts", () => {
    const verifiedAt = new Date("2026-07-01T00:00:00Z");
    expect(isEligibleForSelfServicePasswordReset({ email: "s@example.com", role: "STUDENT", emailVerifiedAt: verifiedAt }, "owner@example.com")).toBe(true);
    expect(isEligibleForSelfServicePasswordReset({ email: "s@example.com", role: "STUDENT", emailVerifiedAt: null }, "owner@example.com")).toBe(false);
    expect(isEligibleForSelfServicePasswordReset({ email: "a@example.com", role: "ADMIN", emailVerifiedAt: verifiedAt }, "owner@example.com")).toBe(false);
    expect(isEligibleForSelfServicePasswordReset({ email: "OWNER@example.com", role: "STUDENT", emailVerifiedAt: verifiedAt }, "owner@example.com")).toBe(false);
    expect(isEligibleForSelfServicePasswordReset(null, "owner@example.com")).toBe(false);
  });
});

describe("canonical origin and fragment token links", () => {
  it("builds verify and reset links with token strictly in URL fragment from canonical server config", () => {
    const env = { NEXT_PUBLIC_APP_URL: "https://englishphile.vn", NODE_ENV: "production", VERCEL_ENV: "production" };
    const verify = buildAuthActionLink("/auth/verify-email", "raw-token-abc", env);
    const reset = buildAuthActionLink("/auth/reset-password", "raw-token-xyz", env);

    expect(verify).toBe("https://englishphile.vn/auth/verify-email#token=raw-token-abc");
    expect(reset).toBe("https://englishphile.vn/auth/reset-password#token=raw-token-xyz");
    expect(new URL(verify).search).toBe("");
    expect(new URL(reset).search).toBe("");
  });

  it("fails closed in production/Vercel when origin is missing, non-HTTPS, loopback, or contains paths", () => {
    expect(() => resolveCanonicalOrigin({ NODE_ENV: "production", VERCEL_ENV: "production" })).toThrow();
    expect(() => resolveCanonicalOrigin({ NODE_ENV: "production", VERCEL_ENV: "production", VERCEL_URL: "app.vercel.app" })).toThrow();
    expect(() => resolveCanonicalOrigin({ NEXT_PUBLIC_APP_URL: "http://englishphile.vn", NODE_ENV: "production", VERCEL_ENV: "production" })).toThrow();
    expect(() => resolveCanonicalOrigin({ NEXT_PUBLIC_APP_URL: "https://localhost:3000", NODE_ENV: "production", VERCEL_ENV: "production" })).toThrow();
    expect(() => resolveCanonicalOrigin({ NEXT_PUBLIC_APP_URL: "https://englishphile.vn/subpath", NODE_ENV: "production" })).toThrow();
  });

  it("falls back to Vercel platform preview URL only on Preview deployments while honoring explicit overrides", () => {
    expect(
      resolveCanonicalOrigin({
        NODE_ENV: "production",
        VERCEL: "1",
        VERCEL_ENV: "preview",
        VERCEL_BRANCH_URL: "englishphile-git-feat.vercel.app",
        VERCEL_URL: "englishphile-abc123.vercel.app",
      }),
    ).toBe("https://englishphile-git-feat.vercel.app");

    expect(
      resolveCanonicalOrigin({
        NODE_ENV: "production",
        VERCEL: "1",
        VERCEL_ENV: "preview",
        AUTH_CANONICAL_ORIGIN: "https://preview.englishphile.vn",
        VERCEL_URL: "englishphile-abc123.vercel.app",
      }),
    ).toBe("https://preview.englishphile.vn");
  });
});

describe("Vercel Web Analytics filtering and sensitive auth headers", () => {
  it("drops analytics events on verification, reset, and forgot-password routes", () => {
    for (const path of [
      "/auth/verify-email",
      "/auth/verify-email#token=SECRET_TOKEN",
      "/auth/reset-password#token=SECRET_TOKEN",
      "/auth/forgot-password",
    ]) {
      expect(filterAnalyticsEvent({ type: "pageview", url: `https://englishphile.vn${path}` })).toBeNull();
    }
    expect(isAnalyticsExcludedPath("/auth/verify-email")).toBe(true);
    expect(isAnalyticsExcludedPath("/auth/reset-password")).toBe(true);
    expect(isAnalyticsExcludedPath("/gym")).toBe(false);
  });

  it("strips fragments and sensitive query parameters from analytics payloads on non-excluded routes", () => {
    const filtered = filterAnalyticsEvent({
      type: "pageview",
      url: "https://englishphile.vn/gym?search=FREE_TEXT&token=SECRET_TOKEN&email=user%40example.com#token=FRAG_SECRET",
    });
    expect(filtered).not.toBeNull();
    expect(filtered?.url).toBe("https://englishphile.vn/gym");
    expect(filtered?.url).not.toContain("SECRET_TOKEN");
    expect(filtered?.url).not.toContain("FRAG_SECRET");
    expect(filtered?.url).not.toContain("user@example.com");
    for (const url of [
      "/auth/sign-in?next=/gym", "/problems/reading?submission=ABC", "/contests/exam/result?attempt=ABC",
      "/contests/exam/mock/review/ABC", "/diagnostic/v2?attempt=ABC", "/analytics/skills/READING", "/profile",
    ]) {
      expect(filterAnalyticsEvent({ type: "pageview", url })).toBeNull();
    }
    expect(filterAnalyticsEvent({ type: "pageview", url: "/wiki/cach-lam-word-formation?search=private" })?.url).toBe("/wiki");
  });

  it("configures no-store, no-referrer, and noindex headers on /auth/* and /api/auth/*", async () => {
    expect(typeof nextConfig.headers).toBe("function");
    const rules = await nextConfig.headers!();
    const authRule = rules.find((rule) => rule.source === "/auth/:path*");
    const apiRule = rules.find((rule) => rule.source === "/api/auth/:path*");
    const signInRule = rules.find((rule) => rule.source === "/auth/sign-in");
    expect(rules.indexOf(signInRule!)).toBeGreaterThan(rules.indexOf(authRule!));
    expect(signInRule?.headers).toEqual(expect.arrayContaining([
      { key: "Cache-Control", value: "no-store, max-age=0" },
      { key: "Referrer-Policy", value: "strict-origin" },
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
    ]));
    for (const rule of [authRule, apiRule]) {
      expect(rule).toBeDefined();
      expect(rule?.headers).toEqual(
        expect.arrayContaining([
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ]),
      );
    }
  });
});

describe("Vietnamese auth email templates and Resend transport", () => {
  it("renders concise Vietnamese text and HTML templates without tracking pixels", () => {
    const signup = renderSignupVerificationEmail({ verifyUrl: "https://englishphile.vn/auth/verify-email#token=abc" });
    const existing = renderExistingAccountVerificationEmail({ verifyUrl: "https://englishphile.vn/auth/verify-email#token=def" });
    const reset = renderPasswordResetEmail({ resetUrl: "https://englishphile.vn/auth/reset-password#token=ghi" });
    const notice = renderPasswordChangedNoticeEmail({
      signInUrl: "https://englishphile.vn/auth/sign-in",
      contactUrl: "https://englishphile.vn/contact",
    });

    for (const rendered of [signup, existing, reset, notice]) {
      expect(rendered.subject.length).toBeGreaterThan(10);
      expect(rendered.text.length).toBeGreaterThan(40);
      expect(rendered.html).toContain("<html lang=\"vi\">");
      expect(rendered.html).not.toMatch(/<img\b/i);
    }
    expect(signup.text).toContain("#token=abc");
    expect(reset.text).toContain("30 phút");
    expect(notice.text).toContain("thu hồi");
  });

  it("sends through Resend REST API with Idempotency-Key and classifies quota/rate/provider errors safely", async () => {
    const fetchMock = vi.fn();
    const transport = createResendTransport({
      config: { apiKey: "re_synthetic_secret", from: "Englishphile <no-reply@example.test>" },
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ id: "msg_123" }), { status: 200 }));
    const ok = await transport.send({
      to: "learner@example.test",
      subject: "Subject",
      text: "Body",
      html: "<p>Body</p>",
      kind: "signup-verify",
      idempotencyKey: "idem-1",
    });
    expect(ok).toEqual({ ok: true, messageId: "msg_123" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe("idem-1");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_synthetic_secret");

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ name: "daily_quota_exceeded", message: "Daily quota reached" }), { status: 429 }),
    );
    const quota = await transport.send({
      to: "learner@example.test",
      subject: "Subject",
      text: "Body",
      html: "<p>Body</p>",
      kind: "signup-verify",
    });
    expect(quota).toEqual({ ok: false, code: "QUOTA_EXCEEDED", retryable: true });

    fetchMock.mockResolvedValueOnce(new Response("upstream error", { status: 502 }));
    const serverErr = await transport.send({
      to: "learner@example.test",
      subject: "Subject",
      text: "Body",
      html: "<p>Body</p>",
      kind: "password-reset",
    });
    expect(serverErr).toEqual({ ok: false, code: "PROVIDER_ERROR", retryable: true });
  });
});
