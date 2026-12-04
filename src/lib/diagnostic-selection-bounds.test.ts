import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), transaction: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { question: { findMany: mocks.findMany }, $transaction: mocks.transaction } }));
vi.mock("@/lib/diagnostic-blueprint", async (load) => ({
  ...(await load<typeof import("@/lib/diagnostic-blueprint")>()),
  getDiagnosticCoverage: vi.fn().mockResolvedValue({ sections: [], warnings: [] }),
}));

import { selectDiagnosticQuestions } from "@/lib/diagnostic";

describe("disabled Listening diagnostic candidate bounds", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (run: (tx: { question: { findMany: typeof mocks.findMany } }) => unknown) =>
      run({ question: { findMany: mocks.findMany } }));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("applies an immutable all-sibling SQL-NULL gate and never selects metadata or sibling rows", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    await selectDiagnosticQuestions();
    expect(mocks.findMany.mock.calls.length).toBeGreaterThan(0);
    expect(mocks.transaction.mock.calls.length).toBeGreaterThan(0);
    for (const [, options] of mocks.transaction.mock.calls) {
      expect(options).toEqual({ isolationLevel: "RepeatableRead" });
    }
    for (const [query] of mocks.findMany.mock.calls) {
      expect(query.take).toBeGreaterThan(0);
      expect(query.take).toBeLessThanOrEqual(80);
      expect(query.select).not.toHaveProperty("metadata");
      expect(query.select.problem.select).not.toHaveProperty("questions");
      const predicates = query.where.AND;
      expect(predicates).toEqual(expect.arrayContaining([
        // The parent relation contains the candidate itself as well as every
        // sibling, so this single gate rejects all unsafe child rows.
        expect.objectContaining({ problem: { is: expect.objectContaining({
          skillType: { not: "LISTENING" },
          questionType: { notIn: expect.arrayContaining(["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"]) },
          questions: { none: { OR: expect.arrayContaining([
            { skillType: "LISTENING" },
            { type: { in: expect.arrayContaining(["LISTENING_MCQ", "LISTENING_SHORT_ANSWER"]) } },
            { metadata: { not: Prisma.AnyNull } },
          ]) } },
        }) } }),
      ]));
    }
  });

  it("retains the existing metadata and sibling projection when Listening is enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await selectDiagnosticQuestions();
    expect(mocks.findMany.mock.calls.length).toBeGreaterThan(0);
    expect(mocks.transaction).not.toHaveBeenCalled();
    for (const [query] of mocks.findMany.mock.calls) {
      expect(query.select.metadata).toBe(true);
      expect(query.select.problem.select.questions).toBeTruthy();
    }
  });
});
