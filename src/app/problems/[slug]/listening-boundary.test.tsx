import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), problem: vi.fn(), safetyQuestions: vi.fn(), transaction: vi.fn(), history: vi.fn(), dto: vi.fn(), rubrics: vi.fn(),
  notFound: vi.fn(() => { throw new Error("NOT_FOUND"); }),
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, isContentAdminUser: () => false }));
vi.mock("@/lib/config", () => ({ getAuthSecret: () => "synthetic-test-key" }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  problem: { findUnique: mocks.problem }, question: { findMany: mocks.safetyQuestions }, submission: { findMany: mocks.history }, $transaction: mocks.transaction,
} }));
vi.mock("@/lib/dto/learner-question", () => ({ learnerQuestionPresentationSelect: { id: true }, toLearnerProblemDTO: mocks.dto }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
vi.mock("@/lib/learner-submission-review", () => ({ getLearnerSubmissionResult: vi.fn().mockResolvedValue(null) }));
import ProblemDetailPage from "@/app/problems/[slug]/page";

const baseProblem = {
  id: "synthetic-problem", contentStatus: "PUBLISHED", skillType: "READING", questionType: "READING_MCQ",
  questions: [{ id: "synthetic-question", skillType: "READING", type: "READING_MCQ", metadata: null, contentStatus: "PUBLISHED", updatedAt: new Date("2026-01-01T00:00:00Z") }],
};

describe("direct learner problem Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.problem.mockResolvedValue(baseProblem);
    mocks.safetyQuestions.mockResolvedValue([{ skillType: "READING", type: "READING_MCQ", metadata: null }]);
    mocks.transaction.mockImplementation(async (callback) => callback({ problem: { findUnique: mocks.problem }, question: { findMany: mocks.safetyQuestions } }));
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

  it("never projects an unsafe previously read question if a later safety read becomes safe", async () => {
    mocks.problem.mockResolvedValue({ ...baseProblem, questions: [{ ...baseProblem.questions[0], skillType: "LISTENING", type: "LISTENING_MCQ" }] });
    mocks.safetyQuestions.mockResolvedValue([{ skillType: "READING", type: "READING_MCQ", metadata: null }]);
    await expect(ProblemDetailPage({ params: Promise.resolve({ slug: "synthetic" }) })).rejects.toThrow("NOT_FOUND");
    expect(mocks.dto).not.toHaveBeenCalled();
  });

  it("reads the DTO and complete safety view in a repeatable-read transaction", async () => {
    await ProblemDetailPage({ params: Promise.resolve({ slug: "synthetic" }) });
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
  });
});
