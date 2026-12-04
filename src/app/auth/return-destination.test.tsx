import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((path: string): never => { throw new Error(`REDIRECT:${path}`); }),
  setSession: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/auth/session", () => ({ setSession: mocks.setSession, clearSession: vi.fn() }));
vi.mock("@/lib/auth/password", () => ({ hashPassword: () => "hash", verifyLoginPassword: () => true }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: mocks.findUnique, findFirst: mocks.findFirst, create: mocks.create } } }));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: async () => ({ status: "allowed" }), RATE_LIMITS: { SIGN_IN: () => ({}), SIGN_UP: () => ({}) } }));

import { signInAction, signUpAction } from "./actions";
import SignInPage from "./sign-in/page";

function form(next?: string) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ email: "learner@example.test", password: "password123", confirmPassword: "password123", fullName: "Học viên", username: "learner" })) data.set(key, value);
  if (next !== undefined) data.set("next", next);
  return data;
}

describe("authentication return destination", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.findUnique.mockResolvedValue({ id: "learner", passwordHash: "hash" }); mocks.findFirst.mockResolvedValue(null); mocks.create.mockResolvedValue({ id: "learner" }); });

  it.each([signInAction, signUpAction])("returns to a requested internal deep link after authentication", async (action) => {
    await expect(action(form("/diagnostic/start?from=gym"))).rejects.toThrow("REDIRECT:/diagnostic/start?from=gym");
  });
  it.each([undefined, "https://evil.example/", "//evil.example/", "/\\evil.example/", "/%2f%2fevil.example/", "/..//evil.example", "/%2e%2e//evil.example"])("uses the dashboard fallback for an unsafe destination %s", async (next) => {
    await expect(signInAction(form(next))).rejects.toThrow("REDIRECT:/dashboard");
  });
  it("preserves the destination through the sign-in form and signup link", async () => {
    const html = renderToStaticMarkup(await SignInPage({ searchParams: Promise.resolve({ next: "/diagnostic" }) }));
    expect(html).toContain('name="next" value="/diagnostic"');
    expect(html).toContain('href="/auth/sign-up?next=%2Fdiagnostic"');
  });
  it.each([signInAction, signUpAction])("retains the destination after a validation failure", async (action) => {
    const data = form("/diagnostic");
    data.set("email", "");
    await expect(action(data)).rejects.toThrow(/REDIRECT:\/auth\/sign-(in|up)\?next=%2Fdiagnostic&error=/);
  });
});
