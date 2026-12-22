import { renderToStaticMarkup } from "react-dom/server";
import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), transaction: vi.fn(), dto: vi.fn(), rubrics: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireUser: vi.fn().mockResolvedValue({ id: "synthetic" }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: mocks.transaction } }));
vi.mock("@/lib/dto/learner-writing-rubric.server", () => ({ getLearnerWritingRubrics: mocks.rubrics }));
vi.mock("@/lib/dto/learner-question", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/dto/learner-question")>(),
  toLearnerQuestionDTO: mocks.dto,
}));
vi.mock("@/components/practice/PracticeClient", () => ({
  PracticeClient: ({ questions, scopeNotice }: { questions: Array<{ id: string }>; scopeNotice?: string }) => (
    <p>{scopeNotice} {questions.map((q) => q.id).join(",")}</p>
  ),
}));
import RandomPracticePage from "@/app/practice/random/page";

describe("bounded disabled Listening random discovery", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.findMany } }));
    mocks.findMany.mockResolvedValue([{ id: "safe", problem: { skillType: "READING", questionType: "MCQ", questions: [] } }]);
    mocks.dto.mockImplementation((value) => ({ id: value.id }));
    mocks.rubrics.mockResolvedValue(new Map());
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("bounds and selects only learner presentation fields while enforcing all-sibling SQL NULL safety in the query", async () => {
    await RandomPracticePage({ searchParams: Promise.resolve({ start: "1", skill: "LISTENING" }) });
    const query = mocks.findMany.mock.calls[0][0];
    expect(query.take).toBe(501);
    expect(query.orderBy).toEqual({ id: "asc" });
    expect(query.select).not.toHaveProperty("metadata");
    expect(query.select).not.toHaveProperty("answer");
    expect(query.select).not.toHaveProperty("explanation");
    expect(query.select).not.toHaveProperty("problem");
    expect(query.where.AND).toEqual(expect.arrayContaining([
      { skillType: { not: "LISTENING" } },
      { type: { notIn: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
      { problem: { is: expect.objectContaining({
        skillType: { not: "LISTENING" },
        questionType: { notIn: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] },
        questions: { none: { OR: [
          { skillType: "LISTENING" },
          { type: { in: ["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"] } },
          { metadata: { not: Prisma.AnyNull } },
        ] } },
      }) } },
    ]));
    expect(mocks.transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: "RepeatableRead" });
    expect(mocks.dto.mock.calls[0][0]).toMatchObject({ id: "safe", metadata: null });
  });

  it("honestly discloses an incomplete bounded result and never selects the sentinel", async () => {
    mocks.findMany.mockResolvedValue(Array.from({ length: 501 }, (_, index) => ({ id: `q${index}`, problem: { skillType: "READING", questionType: "MCQ", questions: [] } })));
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({ start: "1", count: "20" }) }));
    expect(html).toContain("có thể chưa đầy đủ");
    expect(mocks.dto).toHaveBeenCalledTimes(20);
    expect(mocks.dto.mock.calls.every(([value]) => value.id !== "q500")).toBe(true);
  });

  it("reads writing rubric projections through the same safety snapshot", async () => {
    await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) });
    expect(mocks.rubrics).toHaveBeenCalledWith(["safe"], expect.objectContaining({ question: { findMany: mocks.findMany } }));
  });

  it("does not claim an empty result proves no suitable questions exist", async () => {
    mocks.findMany.mockResolvedValue([]);
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({ start: "1" }) }));
    expect(html).toContain("có thể chưa hiển thị");
    expect(html).not.toContain("Không có câu phù hợp");
  });

  it("uses Vietnamese labels and does not present the unfinished wrong-question toggle", async () => {
    const html = renderToStaticMarkup(await RandomPracticePage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain("Kỹ năng");
    expect(html).toContain("Độ khó");
    expect(html).not.toContain("placeholder");
    expect(html).not.toContain("Skill types");
  });
});
