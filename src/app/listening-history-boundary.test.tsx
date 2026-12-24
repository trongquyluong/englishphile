import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  isContentAdminUser: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ requireUser: mocks.requireUser, isContentAdminUser: mocks.isContentAdminUser }));
vi.mock("@/lib/prisma", () => ({ prisma: new Proxy({}, { get: () => ({ findMany: mocks.query, findUnique: mocks.query, count: mocks.query }) }) }));
vi.mock("@/lib/analytics/student", () => ({
  getStudentOverview: mocks.query, getStudentSkillStats: mocks.query, getStudentTopicStats: mocks.query,
  getStudentWrongQuestionStats: mocks.query, percent: vi.fn(),
}));
vi.mock("@/lib/analytics/recommendations", () => ({ getRecommendedProblemsForStudent: mocks.query }));
vi.mock("@/lib/analytics/skills", () => ({ getSkillAnalyticsForStudent: mocks.query }));
vi.mock("@/lib/diagnostics/weakness.server", () => ({ getWeaknessSummary: async () => null }));
vi.mock("@/lib/vocabulary/progress-service", () => ({
  getUserVocabularySummary: async () => ({ dueCount: 4, totalTracked: 8, masteredCount: 2 }),
}));
vi.mock("@/lib/daily-challenge/service", () => ({
  getDailyChallengeSummary: async () => ({
    challengeDate: "2026-12-18",
    challenge: { title: "Thử bài luyện đọc", slug: "synthetic-daily", skillType: "READING", difficulty: "B2", estimatedMinutes: 10 },
    completedCount: 0, completion: null, nextResetAt: "2026-12-18T17:00:00.000Z", serverNow: "2026-12-18T12:00:00.000Z",
  }),
}));
vi.mock("@/lib/diagnostic", () => ({
  getActiveLearningRecommendations: mocks.query, getLatestDiagnosticAttempt: mocks.query,
  getLatestFinishedDiagnosticAttempt: mocks.query, getLatestLearnerDiagnosticResult: mocks.query,
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("REDIRECT"); }), notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }) }));

import DashboardPage from "@/app/dashboard/page";
import StudentAnalyticsPage from "@/app/analytics/page";
import SkillAnalyticsPage from "@/app/analytics/skills/[skillType]/page";
import WrongQuestionsPage from "@/app/wrong-questions/page";

describe("historical learner data without verified Listening provenance", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.requireUser.mockResolvedValue({ id: "synthetic-user", role: "STUDENT" });
    mocks.isContentAdminUser.mockReturnValue(false);
    mocks.query.mockImplementation(() => { throw new Error("HISTORICAL_QUERY"); });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it.each([
    ["dashboard", () => DashboardPage()],
    ["analytics", () => StudentAnalyticsPage()],
    ["skill analytics", () => SkillAnalyticsPage({ params: Promise.resolve({ skillType: "READING" }) })],
    ["Listening analytics", () => SkillAnalyticsPage({ params: Promise.resolve({ skillType: "LISTENING" }) })],
    ["wrong answers", () => WrongQuestionsPage()],
  ])("does not query or display unverified history on %s when disabled", async (_label, render) => {
    const html = renderToStaticMarkup(await render());
    expect(html).toContain("tạm thời không khả dụng");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("keeps safe navigation on the disabled learner dashboard", async () => {
    const html = renderToStaticMarkup(await DashboardPage());
    expect(html).toContain('href="/gym"');
    expect(html).toContain('href="/diagnostic"');
    expect(html).toContain('href="/contests"');
    expect(html).toContain('href="/wiki"');
    expect(html).toContain('href="/problems/synthetic-daily?daily=1"');
    expect(html).toContain('href="/vocabulary?review=due"');
    expect(html).toContain('href="/mistakes#chan-doan-dang-bai"');
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it.each([
    ["dashboard", () => DashboardPage()],
    ["analytics", () => StudentAnalyticsPage()],
    ["skill analytics", () => SkillAnalyticsPage({ params: Promise.resolve({ skillType: "READING" }) })],
    ["wrong answers", () => WrongQuestionsPage()],
  ])("preserves the existing %s path when enabled", async (_label, render) => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await expect(render()).rejects.toThrow("HISTORICAL_QUERY");
  });

  it("does not replace the administrator dashboard when disabled", async () => {
    mocks.requireUser.mockResolvedValue({ id: "synthetic-admin", role: "ADMIN" });
    mocks.isContentAdminUser.mockReturnValue(true);
    await expect(DashboardPage()).rejects.toThrow("HISTORICAL_QUERY");
  });
});

vi.mock("@/components/diagnostic-v2/ResultCards", () => ({ ResultCards: () => null }));
