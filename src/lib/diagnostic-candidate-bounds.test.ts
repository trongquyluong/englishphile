import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { question: { findMany: mocks.findMany } } }));
vi.mock("@/lib/diagnostic-blueprint", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/diagnostic-blueprint")>();
  return { ...actual, getDiagnosticCoverage: async () => ({ sections: [], warnings: [] }) };
});

import { selectDiagnosticQuestions } from "@/lib/diagnostic";

describe("bounded diagnostic candidate queries", () => {
  beforeEach(() => mocks.findMany.mockResolvedValue([]));
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("uses a conservative database parent-and-sibling boundary and excludes metadata from every disabled candidate projection", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    await selectDiagnosticQuestions();
    expect(mocks.findMany.mock.calls.length).toBeGreaterThan(2);
    for (const [query] of mocks.findMany.mock.calls.filter(([query]) => query)) {
      expect(query.take).toBeGreaterThan(0);
      expect(query.take).toBeLessThanOrEqual(35);
      expect(query.where.AND).toEqual(expect.arrayContaining([
        expect.objectContaining({ problem: { is: expect.objectContaining({
          skillType: { not: "LISTENING" },
          questions: { none: { OR: expect.arrayContaining([
            { skillType: "LISTENING" },
            expect.objectContaining({ type: expect.any(Object) }),
            { metadata: { not: Prisma.DbNull } },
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
});
