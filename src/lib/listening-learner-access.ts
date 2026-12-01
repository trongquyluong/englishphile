/** Opt-in for learner Listening delivery; unrelated to the private review workflow. */
export function isListeningLearnerEnabled(environment: NodeJS.ProcessEnv = process.env): boolean {
  return environment.LISTENING_LEARNER_ENABLED === "1";
}

type QuestionBoundary = { skillType: string; type: string; metadata: unknown };
type ProblemBoundary = { skillType: string; questionType: string };
type ContestBoundary = {
  problems: readonly { problem: ProblemBoundary & { questions: readonly QuestionBoundary[] } }[];
  sections: readonly { skillType: string; audioUrl: string | null; transcript: string | null; metadata: unknown; questions: readonly { type: string; metadata: unknown }[] }[];
};

export const contestListeningBoundarySelect = {
  problems: { select: { problem: { select: { skillType: true, questionType: true, questions: { select: { skillType: true, type: true, metadata: true } } } } } },
  sections: { select: { skillType: true, audioUrl: true, transcript: true, metadata: true, questions: { select: { type: true, metadata: true } } } },
} as const;

function hasAudioMetadata(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(hasAudioMetadata);
  return Object.entries(value).some(([key, child]) => {
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (["audio", "audiourl", "audiosrc", "audiopath", "assetref", "transcript", "transcriptadminonly"].includes(normalized)
      && child !== null && child !== undefined && child !== "") return true;
    return hasAudioMetadata(child);
  });
}

/** Conservative in-memory gate for a complete problem and all of its children. */
export function hasListeningContent(problem: ProblemBoundary, questions: readonly QuestionBoundary[]): boolean {
  return problem.skillType === "LISTENING" || problem.questionType.startsWith("LISTENING_") ||
    questions.some((question) => question.skillType === "LISTENING" || question.type.startsWith("LISTENING_") || hasAudioMetadata(question.metadata));
}

export function hasListeningContest(contest: ContestBoundary): boolean {
  return contest.problems.some(({ problem }) => hasListeningContent(problem, problem.questions)) || contest.sections.some((section) =>
    section.skillType === "LISTENING" || Boolean(section.audioUrl) || Boolean(section.transcript) || hasAudioMetadata(section.metadata) ||
    section.questions.some((question) => question.type.startsWith("LISTENING_") || hasAudioMetadata(question.metadata)),
  );
}
import type { Prisma } from "@prisma/client";


export class ListeningLearnerUnavailableError extends Error {}

/** Must run within the caller's transaction before any learner write. */
export async function requireLearnerProblemsAvailable(tx: Pick<Prisma.TransactionClient, "problem">, problemIds: readonly string[]): Promise<void> {
  if (isListeningLearnerEnabled()) return;
  const ids = [...new Set(problemIds)];
  const problems = await tx.problem.findMany({
    where: { id: { in: ids } },
    select: { id: true, skillType: true, questionType: true, questions: { select: { skillType: true, type: true, metadata: true } } },
  });
  if (problems.length !== ids.length || problems.some((problem) => hasListeningContent(problem, problem.questions))) {
    throw new ListeningLearnerUnavailableError();
  }
}

/** Require every recorded question to remain available; never silently shrink an attempt. */
export async function requireLearnerQuestionsAvailable(tx: Pick<Prisma.TransactionClient, "question" | "problem">, questionIds: readonly string[]): Promise<void> {
  if (isListeningLearnerEnabled() || questionIds.length === 0) return;
  const ids = [...new Set(questionIds)];
  const questions = await tx.question.findMany({
    where: { id: { in: ids }, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED" } },
    select: { id: true, problemId: true },
  });
  if (questions.length !== ids.length || new Set(questions.map((question) => question.id)).size !== ids.length) {
    throw new ListeningLearnerUnavailableError();
  }
  await requireLearnerProblemsAvailable(tx, questions.map((question) => question.problemId));
}
