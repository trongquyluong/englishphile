import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  findMany: vi.fn(),
  queryRaw: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser }));
vi.mock("@/lib/prisma", () => ({ prisma: { problem: { findMany: mocks.findMany }, $queryRaw: mocks.queryRaw } }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/diagnostic", () => ({
  getActiveLearningRecommendations: vi.fn(), getLatestDiagnosticAttempt: vi.fn(),
  hasCompletedDiagnostic: vi.fn(),
}));
vi.mock("@/lib/analytics/recommendations", () => ({ getRecommendedProblemsForStudent: vi.fn() }));
vi.mock("@/lib/analytics/student", () => ({ getStudentSkillStats: vi.fn() }));

import GymPage from "@/app/gym/page";
import GymListeningPage from "@/app/gym/listening/page";

describe("learner Listening entry boundary", () => {
  beforeEach(() => {
    mocks.getCurrentUser.mockResolvedValue(null);
    mocks.findMany.mockResolvedValue([]);
    mocks.queryRaw.mockResolvedValue([]);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("hides the navigation card when disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    expect(renderToStaticMarkup(await GymPage())).not.toContain('href="/gym/listening"');
  });

  it("denies direct entry before querying when disabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    await expect(GymListeningPage()).rejects.toThrow("NOT_FOUND");
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("defaults to disabled and never treats the private review flag as learner access", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "");
    vi.stubEnv("LISTENING_REVIEW_WORKFLOW_ENABLED", "1");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(renderToStaticMarkup(await GymPage())).not.toContain('href="/gym/listening"');
    await expect(GymListeningPage()).rejects.toThrow("NOT_FOUND");
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("preserves the Listening card and page when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    expect(renderToStaticMarkup(await GymPage())).toContain('href="/gym/listening"');
    expect(renderToStaticMarkup(await GymListeningPage())).toContain("Luyện nghe");
    expect(mocks.queryRaw).toHaveBeenCalledOnce();
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});

vi.mock("@/components/diagnostic-v2/ResultCards", () => ({ ResultCards: () => null }));
