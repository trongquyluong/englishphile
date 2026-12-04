import { Prisma, QuestionType } from "@prisma/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ListeningLearnerUnavailableError, requireLearnerProblemsAvailable, requireLearnerQuestionsAvailable } from "@/lib/listening-learner-access";

afterEach(() => vi.unstubAllEnvs());

describe("bounded Listening problem availability query", () => {
  it("asks the database for only matching safe problem IDs without loading child rows or metadata", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const findMany = vi.fn().mockResolvedValue([{ id: "p1", _count: { questions: 1 } }, { id: "p2", _count: { questions: 2 } }]);
    const tx = { problem: { findMany } } as never;

    await requireLearnerProblemsAvailable(tx, ["p1", "p2", "p1"]);

    expect(findMany).toHaveBeenCalledOnce();
    const predicate = findMany.mock.calls[0][0].where.AND[3].questions.none.OR[2].metadata.not;
    expect(predicate).toBe(Prisma.AnyNull);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        AND: [
          { id: { in: ["p1", "p2"] } },
          { skillType: { not: "LISTENING" } },
          { questionType: { notIn: Object.values(QuestionType).filter((type) => type.startsWith("LISTENING_")) } },
          { questions: { none: { OR: [
            { skillType: "LISTENING" },
            { type: { in: Object.values(QuestionType).filter((type) => type.startsWith("LISTENING_")) } },
            { metadata: { not: Prisma.AnyNull } },
          ] } } },
        ],
      },
      select: { id: true, _count: { select: { questions: true } } },
      take: 2,
    });
  });

  it("fails closed when any requested parent is missing or excluded by the database predicate", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const findMany = vi.fn().mockResolvedValue([{ id: "p1" }]);
    await expect(requireLearnerProblemsAvailable({ problem: { findMany } } as never, ["p1", "p2"]))
      .rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
  });

  it("fails closed without loading children when a parent has more than 200 questions", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const findMany = vi.fn().mockResolvedValue([{ id: "p1", _count: { questions: 201 } }]);
    await expect(requireLearnerProblemsAvailable({ problem: { findMany } } as never, ["p1"]))
      .rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
  });

  it.each([
    { rows: [{ id: "p1", _count: { questions: 1 } }, { id: "p1", _count: { questions: 1 } }] },
    { rows: [{ id: "p1", _count: { questions: 1 } }, { id: "unrequested", _count: { questions: 1 } }] },
  ])("rejects duplicate or unexpected returned IDs", async ({ rows }) => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const findMany = vi.fn().mockResolvedValue(rows);
    await expect(requireLearnerProblemsAvailable({ problem: { findMany } } as never, ["p1", "p2"]))
      .rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
  });

  it("rejects excessive or malformed inputs before any query", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const findMany = vi.fn();
    const tx = { problem: { findMany } } as never;
    await expect(requireLearnerProblemsAvailable(tx, Array.from({ length: 501 }, (_, i) => `p${i}`)))
      .rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    await expect(requireLearnerProblemsAvailable(tx, [""])).rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    await expect(requireLearnerProblemsAvailable(tx, ["p".repeat(129)])).rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    await expect(requireLearnerProblemsAvailable(tx, ["ế".repeat(43)])).rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("does not query empty input or explicitly enabled learner Listening", async () => {
    const findMany = vi.fn();
    const tx = { problem: { findMany } } as never;
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    await requireLearnerProblemsAvailable(tx, []);
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await requireLearnerProblemsAvailable(tx, ["p1"]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("bounds question IDs before querying when checking an existing attempt", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const questionFindMany = vi.fn();
    const problemFindMany = vi.fn();
    const tx = { question: { findMany: questionFindMany }, problem: { findMany: problemFindMany } } as never;
    await expect(requireLearnerQuestionsAvailable(tx, Array.from({ length: 501 }, (_, i) => `q${i}`)))
      .rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    await expect(requireLearnerQuestionsAvailable(tx, [""])).rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    await expect(requireLearnerQuestionsAvailable(tx, ["q".repeat(129)])).rejects.toBeInstanceOf(ListeningLearnerUnavailableError);
    expect(questionFindMany).not.toHaveBeenCalled();
    expect(problemFindMany).not.toHaveBeenCalled();
  });
});
