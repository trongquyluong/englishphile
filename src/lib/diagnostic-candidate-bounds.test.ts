import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), transaction: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { question: { findMany: mocks.findMany }, $transaction: mocks.transaction } }));
vi.mock("@/lib/diagnostic-blueprint", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/diagnostic-blueprint")>();
  return { ...actual, getDiagnosticCoverage: async () => ({ sections: [], warnings: [] }) };
});

import { isDiagnosticSelectionReady, selectDiagnosticQuestions } from "@/lib/diagnostic";

describe("bounded diagnostic candidate queries", () => {
  beforeEach(() => {
    mocks.findMany.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (callback) => callback({ question: { findMany: mocks.findMany } }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("uses a conservative database parent-and-sibling boundary and excludes metadata from every disabled candidate projection", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    await selectDiagnosticQuestions();
    expect(mocks.findMany.mock.calls.length).toBeGreaterThan(2);
    for (const [query] of mocks.findMany.mock.calls.filter(([query]) => query)) {
      expect(query.take).toBeGreaterThan(0);
      expect(query.take).toBeLessThanOrEqual(50);
      expect(query.where.AND).toEqual(expect.arrayContaining([
        expect.objectContaining({ problem: { is: expect.objectContaining({
          skillType: { not: "LISTENING" },
          questions: { none: { OR: expect.arrayContaining([
            { skillType: "LISTENING" },
            expect.objectContaining({ type: expect.any(Object) }),
            { metadata: { not: Prisma.AnyNull } },
          ]) } },
        }) } }),
      ]));
      expect(query.select).not.toHaveProperty("metadata");
      expect(query.select.problem.select).not.toHaveProperty("questions");
    }
  });

  it("retains the existing enabled-mode candidate projection and finite query limits", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await selectDiagnosticQuestions();
    expect(mocks.findMany.mock.calls.length).toBeGreaterThan(2);
    for (const [query] of mocks.findMany.mock.calls.filter(([query]) => query)) {
      expect(query.take).toBeGreaterThan(0);
      expect(query.select.metadata).toBe(true);
      expect(query.select.problem.select.questions).toBeDefined();
    }
  });

  it("keeps a valid bounded candidate while excluding a parent above the child limit", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.findMany.mockImplementation(async (query) => {
      if (!query?.where?.skillType?.in?.includes("MULTIPLE_CHOICE")) return [];
      const make = (id: string, questions: number) => ({
        id, type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2", rootWord: null,
        orderIndex: 1, prompt: "Choose", options: [{ id: "A", text: "One" }, { id: "B", text: "Two" }],
        answer: { correctOptionId: "A" }, problem: { isDiagnosticEligible: true, diagnosticWeight: 1, _count: { questions } },
      });
      return [make("bounded", 200), make("overflow", 201)];
    });
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.map((question) => question.id)).toEqual(["bounded"]);
    expect(selection.questions[0]).not.toHaveProperty("answer");
    expect(selection.questions[0].problem).not.toHaveProperty("_count");
  });

  it("continues past oversized parents to reach enough safe eligible and fallback questions", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const make = (id: string, type: string, skillType: string, questions: number, eligible: boolean) => ({
      id, type, skillType, difficulty: "B2", rootWord: null, orderIndex: 0, prompt: "Choose",
      options: [{ id: "A", text: "One" }, { id: "B", text: "Two" }], answer: { correctOptionId: "A" },
      problem: { isDiagnosticEligible: eligible, diagnosticWeight: 1, _count: { questions } },
    });
    const rows = [
      ...Array.from({ length: 60 }, (_, i) => make(`a${String(i).padStart(3, "0")}`, "MCQ", "MULTIPLE_CHOICE", 201, true)),
      ...Array.from({ length: 5 }, (_, i) => make(`b${i}`, "MCQ", "MULTIPLE_CHOICE", 1, true)),
      ...Array.from({ length: 3 }, (_, i) => make(`c${i}`, "MCQ", "MULTIPLE_CHOICE", 1, false)),
      ...Array.from({ length: 4 }, (_, i) => make(`r${i}`, "READING_MCQ", "READING", 1, true)),
    ];
    mocks.findMany.mockImplementation(async (query) => {
      if (!query?.where?.skillType?.in) return [];
      const matches = rows.filter((row) => query.where.skillType.in.includes(row.skillType) &&
        query.where.type.in.includes(row.type) && (!query.where.problem.isDiagnosticEligible || row.problem.isDiagnosticEligible));
      const cursorIndex = query.cursor ? matches.findIndex((row) => row.id === query.cursor.id) + 1 : 0;
      return matches.slice(cursorIndex, cursorIndex + query.take);
    });
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.filter((question) => question.type === "MCQ")).toHaveLength(8);
    expect(selection.questions.slice(0, 5).every((question) => question.problem.isDiagnosticEligible)).toBe(true);
    expect(selection.questions.filter((question) => question.type === "READING_MCQ")).toHaveLength(4);
    expect(isDiagnosticSelectionReady(selection)).toBe(true);
  });

  it("marks a budget-limited search incomplete instead of claiming no suitable content", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const rows = Array.from({ length: 501 }, (_, i) => ({
      id: `x${String(i).padStart(3, "0")}`, type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2",
      rootWord: null, orderIndex: 0, prompt: "Choose", options: [{ id: "A", text: "One" }, { id: "B", text: "Two" }],
      answer: { correctOptionId: "A" }, problem: { isDiagnosticEligible: true, diagnosticWeight: 1, _count: { questions: i === 500 ? 1 : 201 } },
    }));
    mocks.findMany.mockImplementation(async (query) => {
      if (!query?.where?.skillType?.in?.includes("MULTIPLE_CHOICE")) return [];
      const start = query.cursor ? rows.findIndex((row) => row.id === query.cursor.id) + 1 : 0;
      return rows.slice(start, start + query.take);
    });
    const selection = await selectDiagnosticQuestions();
    expect(selection.searchIncomplete).toBe(true);
    expect(selection.coverageWarnings.some((warning) => warning.includes("chưa kiểm tra hết"))).toBe(true);
    const scans = mocks.findMany.mock.calls.map(([query]) => query).filter((query) => query?.where?.skillType?.in?.includes("MULTIPLE_CHOICE"));
    expect(scans).toHaveLength(20);
    expect(scans.every((query) => query.take <= 50 && query.orderBy.at(-1).id === "asc")).toBe(true);
    expect(scans.filter((query) => query.cursor).every((query) => query.skip === 1)).toBe(true);
  });

  it("keeps the cursor scan consistent when a cursor row is deleted between pages", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const make = (id: string, questions: number) => ({
      id, type: "MCQ", skillType: "MULTIPLE_CHOICE", difficulty: "B2", rootWord: null,
      orderIndex: 0, prompt: "Choose", options: [{ id: "A", text: "One" }, { id: "B", text: "Two" }],
      answer: { correctOptionId: "A" }, problem: { isDiagnosticEligible: true, diagnosticWeight: 1, _count: { questions } },
    });
    let live = [
      ...Array.from({ length: 60 }, (_, i) => make(`a${String(i).padStart(3, "0")}`, 201)),
      ...Array.from({ length: 8 }, (_, i) => make(`b${i}`, 1)),
    ];
    const fetch = async (query: { where: { skillType?: { in: string[] } }; cursor?: { id: string }; take: number }, snapshot?: typeof live) => {
      if (!query?.where?.skillType?.in?.includes("MULTIPLE_CHOICE")) return [];
      const source = snapshot ?? live;
      const index = query.cursor ? source.findIndex((row) => row.id === query.cursor?.id) : -1;
      if (query.cursor && index < 0) return [];
      const page = source.slice(index + 1, index + 1 + query.take);
      if (!query.cursor && page.length === 50) {
        const removed = page[49].id;
        live = live.filter((row) => row.id !== removed);
      }
      return page;
    };
    mocks.findMany.mockImplementation((query) => fetch(query));
    mocks.transaction.mockImplementation(async (callback, options) => {
      expect(options).toEqual({ isolationLevel: "RepeatableRead" });
      const snapshot = [...live];
      return callback({ question: { findMany: (query: Parameters<typeof fetch>[0]) => fetch(query, snapshot) } });
    });
    const selection = await selectDiagnosticQuestions();
    expect(selection.questions.filter((question) => question.type === "MCQ")).toHaveLength(8);
    expect(mocks.transaction).toHaveBeenCalled();
  });
});
