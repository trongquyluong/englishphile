import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getCurrentUser: vi.fn(), problems: vi.fn(), topics: vi.fn(), sources: vi.fn(), table: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.getCurrentUser, isContentAdminUser: () => false }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  problem: { findMany: mocks.problems }, topic: { findMany: mocks.topics }, sourceCollection: { findMany: mocks.sources }, $transaction: mocks.transaction,
} }));
vi.mock("@/components/problems/ProblemTable", () => ({ ProblemTable: (props: unknown) => { mocks.table(props); return null; } }));
import ProblemsPage from "@/app/problems/page";

const safe = {
  id: "safe", title: "Safe reading", skillType: "READING", questionType: "READING_MCQ", contentStatus: "PUBLISHED",
  sourceCollectionId: "safe-source", sourceCollection: { name: "Safe source" },
  problemTopics: [{ topicId: "safe-topic", topic: { name: "Safe topic", slug: "safe" } }],
  questions: [{ skillType: "READING", type: "READING_MCQ", metadata: null }],
};
const hidden = {
  ...safe, id: "hidden", title: "Hidden audio title", sourceCollectionId: "hidden-source", sourceCollection: { name: "Hidden audio source" },
  problemTopics: [{ topicId: "hidden-topic", topic: { name: "Hidden audio topic", slug: "hidden" } }],
  questions: [{ skillType: "READING", type: "READING_MCQ", metadata: { audioUrl: "/legacy.mp3" } }],
};

describe("problem discovery Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.getCurrentUser.mockResolvedValue(null);
    mocks.problems.mockImplementation(async (query: { where: { AND?: unknown } }) => {
      if (!query.where.AND) return [safe, hidden];
      const { questions, ...safeRow } = safe;
      void questions;
      return [safeRow];
    });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ problem: { findMany: mocks.problems } }));
    mocks.topics.mockResolvedValue([{ id: "hidden-topic", name: "Hidden audio topic", slug: "hidden" }]);
    mocks.sources.mockResolvedValue([{ id: "hidden-source", name: "Hidden audio source" }]);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("hides audio-bearing problems and their metadata, filter options and names when disabled", async () => {
    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({}) }));
    const items = mocks.table.mock.calls[0][0].problems;
    expect(items.map((item: { id: string }) => item.id)).toEqual(["safe"]);
    expect(items[0]).not.toHaveProperty("questions");
    expect(html).not.toContain("Hidden audio source");
    expect(html).not.toContain("Hidden audio topic");
    expect(html).not.toContain('value="listening"');
    expect(html).not.toContain('value="LISTENING"');
  });

  it("preserves discovery when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({}) }));
    expect(mocks.table.mock.calls[0][0].problems.map((item: { id: string }) => item.id)).toEqual(["safe", "hidden"]);
    expect(html).toContain('value="listening"');
  });

  it("paginates enabled Reading results with stable order and preserved filters", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.problems.mockResolvedValue(Array.from({ length: 51 }, (_, index) => ({
      ...safe, id: `reading-${index}`, slug: `reading-${index}`, difficulty: "B2", acceptanceRate: null,
    })));
    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ mode: "reading", difficulty: "B2" }) }));
    expect(mocks.problems.mock.calls[0][0]).toMatchObject({ take: 51, orderBy: [{ orderIndex: "asc" }, { id: "asc" }] });
    expect(mocks.table.mock.calls[0][0].problems).toHaveLength(50);
    expect(html).toContain('href="/problems?mode=reading&amp;difficulty=B2&amp;after=reading-49"');
    await ProblemsPage({ searchParams: Promise.resolve({ mode: "reading", difficulty: "B2", after: "reading-49" }) });
    expect(mocks.problems.mock.calls[1][0]).toMatchObject({ cursor: { id: "reading-49" }, skip: 1, take: 51 });
  });
});
