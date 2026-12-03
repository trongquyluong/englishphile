/** Simulate the database-side safety predicate in route tests that use fake Prisma. */
export function emulateProblemAvailabilityQuery<TQuery>(findMany: (query: TQuery) => Promise<unknown>) {
  return async (query: TQuery): Promise<unknown> => {
    const rows = await findMany(query);
    const typedQuery = query as { select?: { _count?: { select?: { questions?: boolean } } } };
    if (!typedQuery.select?._count?.select?.questions || !Array.isArray(rows)) return rows;
    return rows.filter((problem) => problem && typeof problem.id === "string" &&
      problem.skillType !== "LISTENING" && !String(problem.questionType).startsWith("LISTENING_") &&
      Array.isArray(problem.questions) && problem.questions.every((question: { skillType?: string; type?: string; metadata?: unknown }) =>
        question.skillType !== "LISTENING" && !String(question.type).startsWith("LISTENING_") && question.metadata === null,
      ),
    ).map((problem) => ({ id: problem.id, _count: { questions: problem.questions.length } }));
  };
}
