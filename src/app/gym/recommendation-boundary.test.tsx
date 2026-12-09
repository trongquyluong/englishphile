import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  user: vi.fn(), requireUser: vi.fn(), latest: vi.fn(), completed: vi.fn(),
  active: vi.fn(), fallback: vi.fn(), personalized: vi.fn(), skills: vi.fn(), wrong: vi.fn(),
  findMany: vi.fn(), groupBy: vi.fn(), profileOne: vi.fn(), profileMany: vi.fn(),
  submission: vi.fn(), statusCount: vi.fn(), transaction: vi.fn(), queryRaw: vi.fn(),
  result: vi.fn(), latestResult: vi.fn(), transcript: vi.fn(), redirect: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, requireUser: mocks.requireUser }));
vi.mock("@/lib/analytics/recommendations", () => ({ getRecommendedProblemsForStudent: mocks.fallback }));
vi.mock("@/lib/analytics/student", () => ({ getStudentSkillStats: mocks.skills, getStudentWrongQuestionStats: mocks.wrong }));
vi.mock("@/lib/recommendations", () => ({ getPersonalizedRecommendations: mocks.personalized }));
vi.mock("@/lib/diagnostic", () => ({
  getLatestDiagnosticAttempt: mocks.latest, hasCompletedDiagnostic: mocks.completed,
  getActiveLearningRecommendations: mocks.active, getLearnerDiagnosticResult: mocks.result,
  getLatestLearnerDiagnosticResult: mocks.latestResult, getDiagnosticListeningTranscriptReviews: mocks.transcript,
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    problem: { findMany: mocks.findMany, groupBy: mocks.groupBy },
    userSkillProfile: { findUnique: mocks.profileOne, findMany: mocks.profileMany },
    submission: { findMany: mocks.submission }, userProblemStatus: { count: mocks.statusCount },
    $transaction: mocks.transaction, $queryRaw: mocks.queryRaw,
  },
}));

import GymPage from "@/app/gym/page";
import GymReadingPage from "@/app/gym/reading/page";
import GymUseOfEnglishPage from "@/app/gym/use-of-english/page";
import RecommendationsPage from "@/app/recommendations/page";
import DiagnosticResultPage from "@/app/diagnostic/result/page";

const user = { id: "synthetic-user", role: "STUDENT" };
const result = { id: "synthetic-attempt", score: 1, total: 1, skillBreakdown: [], topicBreakdown: [], scoring: null, estimatedLevel: null, completedAt: new Date(0) };
const safe = { id: "safe", slug: "safe", title: "SAFE_READING", statement: "SAFE_TEXT", difficulty: "B2", skillType: "READING", questionType: "READING_MCQ", questions: [] };
const mixed = { ...safe, id: "mixed", slug: "mixed", title: "MIXED_SECRET", questions: [{ skillType: "LISTENING", type: "LISTENING_MCQ", metadata: { audioUrl: "PRIVATE_MARKER" } }] };

describe("disabled learner Listening recommendation boundaries", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockReset().mockResolvedValue(user); mocks.requireUser.mockResolvedValue(user);
    mocks.latest.mockResolvedValue(null); mocks.completed.mockResolvedValue(false);
    mocks.active.mockResolvedValue([]); mocks.fallback.mockResolvedValue([]); mocks.personalized.mockResolvedValue([]);
    mocks.skills.mockResolvedValue([]); mocks.wrong.mockResolvedValue([]); mocks.findMany.mockResolvedValue([]);
    mocks.groupBy.mockResolvedValue([]); mocks.profileOne.mockResolvedValue(null); mocks.profileMany.mockResolvedValue([]);
    mocks.submission.mockResolvedValue([]); mocks.queryRaw.mockResolvedValue([]); mocks.statusCount.mockResolvedValue(0);
    mocks.result.mockResolvedValue(result); mocks.latestResult.mockResolvedValue(result); mocks.transcript.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (fn) => fn({ problem: { findMany: mocks.findMany } }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("does not load unverified history on the recommendations page", async () => {
    const html = renderToStaticMarkup(await RecommendationsPage());
    expect(html).toContain("tạm thời không khả dụng");
    expect(mocks.active).not.toHaveBeenCalled(); expect(mocks.fallback).not.toHaveBeenCalled();
    expect(mocks.wrong).not.toHaveBeenCalled(); expect(mocks.completed).not.toHaveBeenCalled();
  });

  it("keeps Gym navigation without reading personal histories or recommendations", async () => {
    const html = renderToStaticMarkup(await GymPage());
    expect(html).toContain('href="/gym/reading"'); expect(html).toContain('href="/gym/use-of-english"');
    expect(mocks.latest).not.toHaveBeenCalled(); expect(mocks.completed).not.toHaveBeenCalled();
    expect(mocks.active).not.toHaveBeenCalled(); expect(mocks.fallback).not.toHaveBeenCalled();
    expect(mocks.skills).not.toHaveBeenCalled(); expect(mocks.submission).not.toHaveBeenCalled(); expect(mocks.statusCount).not.toHaveBeenCalled();
  });

  it("does not query independent personalized recommendations on a verified diagnostic result", async () => {
    const html = renderToStaticMarkup(await DiagnosticResultPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Kết quả đầu vào · Phiên bản cũ"); expect(html).toContain("Gợi ý cá nhân tạm thời không khả dụng"); expect(mocks.active).not.toHaveBeenCalled();
  });

  it("links to the Reading bank without loading an oversized child set", async () => {
    mocks.findMany.mockResolvedValue([{ ...safe, questions: Array.from({ length: 201 }, () => ({ skillType: "READING", type: "READING_MCQ", metadata: null })) }]);
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(html).not.toContain("SAFE_READING");
    expect(html).toContain('href="/problems?mode=reading"');
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("does not load Reading rows or personal history when safety cannot be bounded", async () => {
    mocks.findMany.mockResolvedValue([safe, mixed]);
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(html).not.toContain("SAFE_READING"); expect(html).not.toContain("MIXED_SECRET"); expect(html).not.toContain("PRIVATE_MARKER");
    expect(mocks.transaction).not.toHaveBeenCalled(); expect(mocks.findMany).not.toHaveBeenCalled(); expect(mocks.personalized).not.toHaveBeenCalled();
    expect(mocks.profileOne).not.toHaveBeenCalled(); expect(mocks.completed).not.toHaveBeenCalled();
  });

  it("does not read adversarial unbounded child metadata from the Reading entry", async () => {
    const oversized = "x".repeat(2_000_000);
    let deeplyNested: unknown = { audio: "synthetic" };
    for (let index = 0; index < 20_000; index++) deeplyNested = { child: deeplyNested };
    mocks.findMany.mockResolvedValue([{ ...safe, questions: [{ skillType: "READING", type: "READING_MCQ", metadata: { oversized, deeplyNested } }] }]);
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(html).toContain('href="/problems?mode=reading"');
    expect(html).not.toContain("SAFE_READING");
  });

  it("shows the Reading bank link before authentication or data access", async () => {
    mocks.user.mockRejectedValueOnce(new Error("synthetic auth failure"));
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(html).toContain('href="/problems?mode=reading"');
    expect(mocks.user).not.toHaveBeenCalled();
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("still authenticates and loads Reading normally when enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.findMany.mockResolvedValue([safe]);
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(mocks.user).toHaveBeenCalledOnce();
    expect(mocks.findMany).toHaveBeenCalledOnce();
    expect(html).toContain("SAFE_READING");
  });

  it("does not report unverified Use of English counts or skill histories", async () => {
    const html = renderToStaticMarkup(await GymUseOfEnglishPage());
    expect(html).toContain("Số bài tạm thời không khả dụng");
    expect(mocks.groupBy).not.toHaveBeenCalled(); expect(mocks.profileMany).not.toHaveBeenCalled();
  });

  it("keeps enabled recommendation and count flows", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await RecommendationsPage(); await GymUseOfEnglishPage(); await GymPage(); await GymReadingPage();
    expect(mocks.active).toHaveBeenCalled(); expect(mocks.wrong).toHaveBeenCalled();
    expect(mocks.findMany).toHaveBeenCalled();
    expect(mocks.personalized).toHaveBeenCalled();
    expect(mocks.latest).toHaveBeenCalled(); expect(mocks.submission).toHaveBeenCalled();
  });
});

vi.mock("@/components/diagnostic-v2/ResultCards", () => ({ ResultCards: () => null }));
