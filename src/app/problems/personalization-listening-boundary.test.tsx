import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), problems: vi.fn(), topics: vi.fn(), sources: vi.fn(), statuses: vi.fn(),
  diagnostic: vi.fn(), skills: vi.fn(), weakTopics: vi.fn(), table: vi.fn(), transaction: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, isContentAdminUser: () => false }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  problem: { findMany: mocks.problems }, topic: { findMany: mocks.topics }, sourceCollection: { findMany: mocks.sources },
  userProblemStatus: { findMany: mocks.statuses }, diagnosticAttempt: { findFirst: mocks.diagnostic },
  userSkillProfile: { findMany: mocks.skills }, userTopicProfile: { findMany: mocks.weakTopics },
  $transaction: mocks.transaction,
} }));
vi.mock("@/components/problems/ProblemTable", () => ({ ProblemTable: (props: unknown) => { mocks.table(props); return null; } }));
import ProblemsPage from "./page";

const safe = { id: "safe", title: "Bài an toàn", skillType: "READING", questionType: "READING_MCQ", contentStatus: "PUBLISHED", sourceCollectionId: null, sourceCollection: null, problemTopics: [], questions: [{ skillType: "READING", type: "READING_MCQ", metadata: null }] };

describe("problem personalization Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue({ id: "test-user" });
    mocks.problems.mockImplementation(async (query: { where: { AND?: unknown } }) => {
      if (!query.where.AND) return [safe];
      const { questions, ...safeRow } = safe;
      void questions;
      return [safeRow];
    });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ problem: { findMany: mocks.problems } }));
    mocks.topics.mockResolvedValue([]); mocks.sources.mockResolvedValue([]);
    mocks.statuses.mockResolvedValue([{ problemId: "safe", status: "SOLVED" }]);
    mocks.diagnostic.mockResolvedValue({ estimatedLevel: "B2" }); mocks.skills.mockResolvedValue([]); mocks.weakTopics.mockResolvedValue([]);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it.each(["level", "challenge", "weak-skill", "weak-topic", "wrong", "not-attempted"])('ignores unverified %s history when disabled', async (personalized) => {
    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ personalized, status: "WRONG" }) }));
    expect(mocks.diagnostic).not.toHaveBeenCalled(); expect(mocks.skills).not.toHaveBeenCalled();
    expect(mocks.weakTopics).not.toHaveBeenCalled(); expect(mocks.statuses).not.toHaveBeenCalled();
    expect(mocks.table.mock.calls[0][0]).toMatchObject({ showProgress: false });
    expect(html).toContain("Gợi ý và trạng thái cá nhân tạm thời chưa khả dụng");
  });

  it("retains public non-personal browsing without presenting fabricated progress", async () => {
    renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({}) }));
    expect(mocks.problems).toHaveBeenCalledOnce();
    expect(mocks.statuses).not.toHaveBeenCalled();
    expect(mocks.table.mock.calls[0][0]).toMatchObject({ showProgress: false });
  });

  it("uses saved history and status when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ personalized: "level" }) }));
    expect(mocks.diagnostic).toHaveBeenCalledOnce(); expect(mocks.statuses).toHaveBeenCalledOnce();
    expect(mocks.table.mock.calls[0][0]).toMatchObject({ showProgress: true });
  });

  it("filters status in the database before paginating, and bounds the progress lookup", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await ProblemsPage({ searchParams: Promise.resolve({ mode: "reading", status: "WRONG" }) });
    expect(mocks.problems.mock.calls[0][0]).toMatchObject({
      take: 51,
      where: { AND: [{ userStatuses: { some: { userId: "test-user", status: "WRONG" } } }] },
    });
    expect(mocks.statuses).toHaveBeenCalledWith({
      where: { userId: "test-user", problemId: { in: ["safe"] } },
      select: { problemId: true, status: true },
    });
  });

  it("treats rows without a status as not attempted before pagination", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await ProblemsPage({ searchParams: Promise.resolve({ status: "NOT_ATTEMPTED" }) });
    expect(mocks.problems.mock.calls[0][0].where.AND).toEqual([{ OR: [
      { userStatuses: { none: { userId: "test-user" } } },
      { userStatuses: { some: { userId: "test-user", status: "NOT_ATTEMPTED" } } },
    ] }]);
  });
});
