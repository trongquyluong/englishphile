import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), problem: vi.fn(), safetyQuestions: vi.fn(), history: vi.fn(), dto: vi.fn(), rubrics: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }),
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, isContentAdminUser: () => false }));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "synthetic-test-key" }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  problem: { findUnique: mocks.problem }, question: { findMany: mocks.safetyQuestions }, submission: { findMany: mocks.history },
} }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: { id: true }, toLearnerProblemDTO: mocks.dto }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
import ProblemDetailPage from "@/app/problems/[slug]/page";

const baseProblem = {
  id: "synthetic-problem", contentStatus: "PUBLISHED", skillType: "READING", questionType: "READING_MCQ",
  questions: [{ id: "synthetic-question", contentStatus: "PUBLISHED", updatedAt: new Date("2026-01-01T00:00:00Z") }],
};

describe("direct learner problem Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.problem.mockResolvedValue(baseProblem);
    mocks.safetyQuestions.mockResolvedValue([{ skillType: "READING", type: "READING_MCQ", metadata: null }]);
    mocks.dto.mockImplementation((value) => value);
    mocks.rubrics.mockResolvedValue(new Map());
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it.each([
    ["parent skill", { ...baseProblem, skillType: "LISTENING" }, []],
    ["parent type", { ...baseProblem, questionType: "LISTENING_MCQ" }, []],
    ["mixed child", baseProblem, [{ skillType: "LISTENING", type: "READING_MCQ", metadata: null }]],
    ["legacy audio child", baseProblem, [{ skillType: "READING", type: "READING_MCQ", metadata: { audioUrl: "/legacy.mp3" } }]],
  ])("rejects %s when disabled before emitting learner data", async (_label, problem, children) => {
    mocks.problem.mockResolvedValue(problem);
    mocks.safetyQuestions.mockResolvedValue(children);
    await expect(ProblemDetailPage({ params: Promise.resolve({ slug: "synthetic" }) })).rejects.toThrow("NOT_FOUND");
    expect(mocks.dto).not.toHaveBeenCalled();
  });

  it("allows normal reading when disabled", async () => {
    await expect(ProblemDetailPage({ params: Promise.resolve({ slug: "synthetic" }) })).resolves.toBeTruthy();
    expect(mocks.dto).toHaveBeenCalledOnce();
  });

  it("allows Listening with explicit opt-in", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.problem.mockResolvedValue({ ...baseProblem, skillType: "LISTENING", questionType: "LISTENING_MCQ" });
    await expect(ProblemDetailPage({ params: Promise.resolve({ slug: "synthetic" }) })).resolves.toBeTruthy();
    expect(mocks.safetyQuestions).not.toHaveBeenCalled();
  });
});
