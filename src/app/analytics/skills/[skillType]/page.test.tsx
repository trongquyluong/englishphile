import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/session", () => ({ requireUser: async () => ({ id: "student", role: "STUDENT" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { userSkillProfile: { findUnique: async () => null } } }));
vi.mock("@/lib/analytics/skills", () => ({
  getSkillAnalyticsForStudent: async () => ({
    skill: { skillType: "READING", label: "Đọc", accuracy: 1, attempted: 1, correct: 1, statusLabel: "Ổn", needsReview: 1 },
    relatedTopics: [], recommendedProblems: [], wrongQuestions: [],
    recentSubmissions: [
      { id: "sample", mode: "RANDOM_PRACTICE", status: "ACCEPTED", score: 1, total: 1, problem: { title: "Bài mẫu", slug: "mau" } },
      { id: "full", mode: "SINGLE_PROBLEM", status: "ACCEPTED", score: 1, total: 1, problem: { title: "Bài đầy đủ", slug: "day-du" } },
    ],
  }),
}));

import SkillAnalyticsPage from "@/app/analytics/skills/[skillType]/page";

describe("skill history", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("labels a random sample and uses neutral wording for unscored answers", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const page = await SkillAnalyticsPage({ params: Promise.resolve({ skillType: "READING" }) });
    const html = renderToStaticMarkup(page);
    expect(html).toContain("Luyện ngẫu nhiên (các câu đã chọn)");
    expect(html.match(/Luyện ngẫu nhiên \(các câu đã chọn\)/g)).toHaveLength(1);
    expect(html).not.toContain("chấm tay");
  });
});
