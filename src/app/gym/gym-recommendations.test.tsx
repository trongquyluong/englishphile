import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  latest: vi.fn(),
  completed: vi.fn(),
  active: vi.fn(),
  fallback: vi.fn(),
  skills: vi.fn(),
  submissions: vi.fn(),
  wrongCount: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/analytics/recommendations", () => ({ getRecommendedProblemsForStudent: mocks.fallback }));
vi.mock("@/lib/analytics/student", () => ({ getStudentSkillStats: mocks.skills }));
vi.mock("@/lib/diagnostic", () => ({
  getLatestDiagnosticAttempt: mocks.latest,
  hasCompletedDiagnostic: mocks.completed,
  getActiveLearningRecommendations: mocks.active,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    timedPracticeAttempt: { findMany: vi.fn().mockResolvedValue([]) },
    submission: { findMany: mocks.submissions },
    userProblemStatus: { count: mocks.wrongCount },
  },
}));

import GymPage from "@/app/gym/page";

describe("Gym hero recommendation and vocabulary separation", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.user.mockResolvedValue({ id: "student-1", role: "STUDENT" });
    mocks.latest.mockResolvedValue({ status: "COMPLETED" });
    mocks.completed.mockResolvedValue(true);
    mocks.skills.mockResolvedValue([]);
    mocks.submissions.mockResolvedValue([]);
    mocks.wrongCount.mockResolvedValue(0);
    mocks.active.mockResolvedValue([]);
    mocks.fallback.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("shows the first published recommendation in the hero and avoids duplicating it below", async () => {
    mocks.active.mockResolvedValue([
      {
        problemId: "p-draft",
        reason: "Draft should never show",
        problem: {
          id: "p-draft",
          slug: "draft-hidden",
          title: "Hidden draft problem",
          skillType: "READING",
          questionType: "READING_MCQ",
          difficulty: "B2",
          contentStatus: "DRAFT",
        },
      },
      {
        problemId: "p-1",
        reason: "Bạn cần củng cố cụm từ cố định trong ngữ cảnh dài.",
        problem: {
          id: "p-1",
          slug: "public-archive-private-shortlist",
          title: "Guided Cloze · HSG: The public archive’s private shortlist",
          skillType: "GUIDED_CLOZE",
          questionType: "GUIDED_CLOZE",
          difficulty: "HSG",
          contentStatus: "PUBLISHED",
        },
      },
    ]);
    mocks.fallback.mockResolvedValue([
      {
        id: "p-2",
        slug: "academic-collocations-set-2",
        title: "Academic collocations in argument essays",
        skillType: "COLLOCATIONS",
        questionType: "MCQ",
        difficulty: "C1",
        reason: "Phù hợp với trình độ C1 hiện tại của bạn.",
        problemTopics: [],
      },
    ]);

    const html = renderToStaticMarkup(await GymPage());

    expect(html).toContain("Bài gợi ý");
    expect(html).toContain("The public archive’s private shortlist");
    expect(html).toContain("Guided Cloze · HSG");
    expect(html).toContain("Bắt đầu bài này");
    expect(html).toContain('href="/problems/public-archive-private-shortlist"');
    expect(html.match(/href="\/problems\/public-archive-private-shortlist"/g)).toHaveLength(1);
    expect(html).toContain("Academic collocations in argument essays");
    expect(html).not.toContain("Hidden draft problem");
    expect(html).not.toContain("/gym/vocabulary");
    expect(html).not.toContain("Học từ vựng B1–C2");
  });

  it("removes vocabulary CTAs from guest Gym view", async () => {
    mocks.user.mockResolvedValue(null);
    const html = renderToStaticMarkup(await GymPage());

    expect(html).not.toContain("/gym/vocabulary");
    expect(html).not.toContain("Học từ vựng B1–C2");
    expect(html).toContain("Bắt đầu miễn phí");
  });
});

vi.mock("@/components/diagnostic-v2/ResultCards", () => ({ ResultCards: () => null }));
