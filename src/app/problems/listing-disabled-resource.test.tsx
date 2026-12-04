import { renderToStaticMarkup } from "react-dom/server";
import { Prisma } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), problem: vi.fn(), topic: vi.fn(), source: vi.fn(), transaction: vi.fn(), table: vi.fn(), selectedTopic: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, isContentAdminUser: () => false }));
vi.mock("@/lib/prisma", () => ({ prisma: {
  problem: { findMany: mocks.problem }, topic: { findMany: mocks.topic }, sourceCollection: { findMany: mocks.source },
  $transaction: mocks.transaction,
} }));
vi.mock("@/components/problems/ProblemTable", () => ({ ProblemTable: (props: unknown) => { mocks.table(props); return null; } }));

import ProblemsPage from "./page";

afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe("disabled problem bank resource boundary", () => {
  it("requests a bounded metadata-free safe subset within one snapshot", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.problem.mockResolvedValue([]);
    mocks.topic.mockRejectedValue(new Error("unexpected topic read"));
    mocks.source.mockRejectedValue(new Error("unexpected source read"));
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ problem: { findMany: mocks.problem } }));

    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ mode: "listening", skill: "READING" }) }));

    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
    const query = mocks.problem.mock.calls[0][0];
    expect(query.take).toBe(51);
    expect(query.select.questions).toBeUndefined();
    expect(query.select.problemTopics.take).toBe(2);
    expect(query.where.AND).toEqual(expect.arrayContaining([
      expect.objectContaining({ contentStatus: "PUBLISHED", skillType: "READING" }),
      { skillType: { not: "LISTENING" } },
      { questionType: { notIn: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
      { questions: {
        some: { contentStatus: "PUBLISHED" },
        none: { OR: [
          { skillType: "LISTENING" },
          { type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
          { metadata: { not: Prisma.AnyNull } },
        ] },
      } },
    ]));
    expect(mocks.topic).not.toHaveBeenCalled();
    expect(mocks.source).not.toHaveBeenCalled();
    expect(html).toContain("Chưa có bài trong phạm vi hiển thị");
    expect(html).toContain("Một số bài và bộ lọc có thể chưa hiển thị");
  });

  it("discloses the limit without displaying a 51st item", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ problem: { findMany: mocks.problem } }));
    mocks.problem.mockResolvedValue(Array.from({ length: 51 }, (_, index) => ({
      id: `test-${index}`, title: `Bài ${index}`, slug: `bai-${index}`, skillType: "READING", difficulty: "B2",
      contentStatus: "PUBLISHED", acceptanceRate: null, sourceCollectionId: null, sourceCollection: null, problemTopics: [],
    })));

    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({}) }));

    expect(html).toContain("Kết quả có thể chưa đầy đủ");
    expect(mocks.table.mock.calls[0][0].problems).toHaveLength(50);
  });

  it("offers the next bounded page while preserving Reading filters", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ problem: { findMany: mocks.problem } }));
    mocks.problem.mockResolvedValue(Array.from({ length: 51 }, (_, index) => ({
      id: `test-${index}`, title: `Bài ${index}`, slug: `bai-${index}`, skillType: "READING", difficulty: "B2",
      contentStatus: "PUBLISHED", acceptanceRate: null, sourceCollectionId: null, sourceCollection: null, problemTopics: [],
    })));

    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ mode: "reading", difficulty: "B2" }) }));
    expect(html).toContain('href="/problems?mode=reading&amp;difficulty=B2&amp;after=test-49"');
    expect(html).toContain("Trang tiếp theo");

    await ProblemsPage({ searchParams: Promise.resolve({ mode: "reading", difficulty: "B2", after: "test-49" }) });
    expect(mocks.problem.mock.calls[1][0]).toMatchObject({ cursor: { id: "test-49" }, skip: 1, take: 51 });
  });

  it("retains a selected topic beyond the two displayed topics when linked to a visible safe problem", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.problem.mockResolvedValue([{
      id: "safe-problem", title: "Bài an toàn", slug: "bai-an-toan", skillType: "READING", difficulty: "B2",
      contentStatus: "PUBLISHED", acceptanceRate: null, sourceCollectionId: null, sourceCollection: null,
      problemTopics: [
        { topicId: "topic-a", topic: { name: "Topic A", slug: "topic-a" } },
        { topicId: "topic-b", topic: { name: "Topic B", slug: "topic-b" } },
      ],
    }]);
    mocks.selectedTopic.mockResolvedValue({ topicId: "topic-third", topic: { name: "Topic thứ ba", slug: "topic-third" } });
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({
      problem: { findMany: mocks.problem }, problemTopic: { findFirst: mocks.selectedTopic },
    }));

    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ topic: "topic-third" }) }));

    expect(mocks.selectedTopic).toHaveBeenCalledWith({
      where: { problemId: { in: ["safe-problem"] }, topic: { slug: "topic-third" } },
      select: { topicId: true, topic: { select: { name: true, slug: true } } },
    });
    expect(html).toContain('<option value="topic-third" selected="">Topic thứ ba</option>');
  });

  it("treats an inaccessible selected topic as unavailable without inventing its name", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.problem.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({
      problem: { findMany: mocks.problem }, problemTopic: { findFirst: mocks.selectedTopic },
    }));

    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ topic: "hidden-topic" }) }));

    expect(mocks.selectedTopic).not.toHaveBeenCalled();
    expect(html).toContain("Topic đã chọn không khả dụng trong phạm vi hiển thị");
    expect(html).not.toContain('value="hidden-topic"');
  });

  it("never looks up a selected topic using the non-displayed sentinel problem", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.problem.mockResolvedValue(Array.from({ length: 51 }, (_, index) => ({
      id: `test-${index}`, title: `Bài ${index}`, slug: `bai-${index}`, skillType: "READING", difficulty: "B2",
      contentStatus: "PUBLISHED", acceptanceRate: null, sourceCollectionId: null, sourceCollection: null, problemTopics: [],
    })));
    mocks.selectedTopic.mockResolvedValue(null);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({
      problem: { findMany: mocks.problem }, problemTopic: { findFirst: mocks.selectedTopic },
    }));

    const html = renderToStaticMarkup(await ProblemsPage({ searchParams: Promise.resolve({ topic: "hidden-topic" }) }));

    const ids = mocks.selectedTopic.mock.calls[0][0].where.problemId.in;
    expect(ids).toHaveLength(50);
    expect(ids).not.toContain("test-50");
    expect(html).toContain("Topic đã chọn không khả dụng trong phạm vi hiển thị");
    expect(html).not.toContain('value="hidden-topic"');
  });
});
