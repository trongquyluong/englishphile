import { types as nodeTypes } from "node:util";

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

// These in-memory limits do not bound the database transfer or JSON parsing
// that occurs before this classifier receives a value.
const MAX_DEPTH = 32;
const MAX_NODES = 4_096;
const MAX_CHILDREN = 256;
const MAX_QUESTION_CHILDREN = 200;
const MAX_KEY_BYTES = 1_024;
const MAX_METADATA_BYTES = 65_536;
const AUDIO_KEYS = new Set(["audio", "audiourl", "audiosrc", "audiopath", "assetref", "transcript", "transcriptadminonly"]);
const encoder = new TextEncoder();

type MetadataBudget = { nodes: number; bytes: number };

function hasAudioMetadata(value: unknown, budget: MetadataBudget): boolean {
  const stack: { value: unknown; depth: number }[] = [{ value, depth: 0 }];
  const seen = new WeakSet<object>();
  const addBytes = (text: string, perItemLimit: number) => {
    // UTF-8 requires at least as many bytes as UTF-16 code units. Avoid a
    // temporary encoded copy altogether for an already overlong string.
    if (text.length > perItemLimit || text.length > MAX_METADATA_BYTES - budget.bytes) return false;
    const bytes = encoder.encode(text).byteLength;
    budget.bytes += bytes;
    return bytes <= perItemLimit && budget.bytes <= MAX_METADATA_BYTES;
  };

  try {
    while (stack.length) {
      const current = stack.pop()!;
      if (++budget.nodes > MAX_NODES || current.depth > MAX_DEPTH) return true;
      if (current.value === null) continue;
      if (typeof current.value === "string") {
        if (!addBytes(current.value, MAX_METADATA_BYTES)) return true;
        continue;
      }
      if (typeof current.value === "number") {
        if (!Number.isFinite(current.value)) return true;
        continue;
      }
      if (typeof current.value === "boolean") continue;
      if (typeof current.value !== "object") return true;

      const object = current.value;
      // Proxy traps can conceal keys or fabricate property descriptors without
      // throwing. Only ordinary JSON objects/arrays are eligible for review.
      if (nodeTypes.isProxy(object)) return true;
      if (seen.has(object)) return true;
      seen.add(object);
      if (Object.getOwnPropertySymbols(object).length) return true;

      if (Array.isArray(object)) {
        if (Object.getPrototypeOf(object) !== Array.prototype || object.length > MAX_CHILDREN) return true;
        let enumerableCount = 0;
        for (const key in object) {
          if (!Object.prototype.hasOwnProperty.call(object, key) || ++enumerableCount > object.length ||
              !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= object.length) return true;
        }
        if (enumerableCount !== object.length) return true;
        for (let index = object.length - 1; index >= 0; index -= 1) {
          const descriptor = Object.getOwnPropertyDescriptor(object, String(index));
          if (!descriptor || !("value" in descriptor)) return true;
          stack.push({ value: descriptor.value, depth: current.depth + 1 });
        }
        if (Object.getOwnPropertyNames(object).length !== object.length + 1) return true;
        continue;
      }

      const prototype = Object.getPrototypeOf(object);
      if (prototype !== Object.prototype && prototype !== null) return true;
      let children = 0;
      for (const key in object) {
        if (!Object.prototype.hasOwnProperty.call(object, key) || ++children > MAX_CHILDREN || !addBytes(key, MAX_KEY_BYTES)) return true;
        const descriptor = Object.getOwnPropertyDescriptor(object, key);
        if (!descriptor || !("value" in descriptor)) return true;
        const child: unknown = descriptor.value;
        const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (AUDIO_KEYS.has(normalized) && child !== null && child !== undefined && child !== "") return true;
        stack.push({ value: child, depth: current.depth + 1 });
      }
      // Hidden own properties are not representable in parsed JSON and must not
      // silently evade checks. The value is already in memory at this point.
      if (Object.getOwnPropertyNames(object).length !== children) return true;
    }
  } catch {
    // Invalid runtime objects, including throwing proxies, cannot be trusted.
    return true;
  }
  return false;
}

function snapshotDenseArray<T>(value: readonly T[], limit: number): T[] | null {
  if (nodeTypes.isProxy(value) || !Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return null;
  const length = Object.getOwnPropertyDescriptor(value, "length")?.value;
  if (typeof length !== "number" || !Number.isSafeInteger(length) || length < 0 || length > limit ||
      Object.getOwnPropertySymbols(value).length || Object.getOwnPropertyNames(value).length !== length + 1) return null;
  const result: T[] = [];
  for (let index = 0; index < length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (!descriptor || !("value" in descriptor)) return null;
    result.push(descriptor.value as T);
  }
  return result;
}

function hasListeningProblem(problem: ProblemBoundary, questions: readonly QuestionBoundary[], budget: MetadataBudget): boolean {
  if (!problem || nodeTypes.isProxy(problem) || typeof problem.skillType !== "string" || typeof problem.questionType !== "string") return true;
  const children = snapshotDenseArray(questions, MAX_QUESTION_CHILDREN);
  if (!children || problem.skillType === "LISTENING" || problem.questionType.startsWith("LISTENING_")) return true;
  for (let index = 0; index < children.length; index += 1) {
    const question = children[index];
    if (!question || nodeTypes.isProxy(question) || typeof question.skillType !== "string" || typeof question.type !== "string" ||
        question.skillType === "LISTENING" || question.type.startsWith("LISTENING_") || hasAudioMetadata(question.metadata, budget)) return true;
  }
  return false;
}

/** Conservative in-memory gate for a complete problem and all of its children. */
export function hasListeningContent(problem: ProblemBoundary, questions: readonly QuestionBoundary[]): boolean {
  try {
    return hasListeningProblem(problem, questions, { nodes: 0, bytes: 0 });
  } catch {
    return true;
  }
}

export function hasListeningContest(contest: ContestBoundary): boolean {
  try {
    if (!contest || nodeTypes.isProxy(contest)) return true;
    const problems = snapshotDenseArray(contest.problems, MAX_QUESTION_CHILDREN);
    const sections = snapshotDenseArray(contest.sections, MAX_QUESTION_CHILDREN);
    if (!problems || !sections) return true;
    const budget: MetadataBudget = { nodes: 0, bytes: 0 };
    for (let index = 0; index < problems.length; index += 1) {
      const entry = problems[index];
      if (!entry || nodeTypes.isProxy(entry) || !entry.problem || nodeTypes.isProxy(entry.problem) ||
          hasListeningProblem(entry.problem, entry.problem.questions, budget)) return true;
    }
    for (let index = 0; index < sections.length; index += 1) {
      const section = sections[index];
      if (!section || nodeTypes.isProxy(section) || typeof section.skillType !== "string") return true;
      const questions = snapshotDenseArray(section.questions, MAX_QUESTION_CHILDREN);
      if (!questions || section.skillType === "LISTENING" || Boolean(section.audioUrl) || Boolean(section.transcript) ||
          hasAudioMetadata(section.metadata, budget)) return true;
      for (let childIndex = 0; childIndex < questions.length; childIndex += 1) {
        const question = questions[childIndex];
        if (!question || nodeTypes.isProxy(question) || typeof question.type !== "string" ||
            question.type.startsWith("LISTENING_") || hasAudioMetadata(question.metadata, budget)) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}
import { Prisma, QuestionType } from "@prisma/client";


export class ListeningLearnerUnavailableError extends Error {}

const MAX_AVAILABILITY_IDS = 500;
const MAX_AVAILABILITY_ID_BYTES = 128;
const listeningQuestionTypes = Object.values(QuestionType).filter((type) => type.startsWith("LISTENING_"));

function validAvailabilityId(id: unknown): id is string {
  return typeof id === "string" && id.length > 0 && id.length <= MAX_AVAILABILITY_ID_BYTES &&
    Boolean(id.trim()) && encoder.encode(id).byteLength <= MAX_AVAILABILITY_ID_BYTES;
}

/** Must run within the caller's transaction before any learner write. */
export async function requireLearnerProblemsAvailable(tx: Pick<Prisma.TransactionClient, "problem">, problemIds: readonly string[]): Promise<void> {
  if (isListeningLearnerEnabled()) return;
  if (problemIds.length > MAX_AVAILABILITY_IDS || problemIds.some((id) => !validAvailabilityId(id))) {
    throw new ListeningLearnerUnavailableError();
  }
  const ids = [...new Set(problemIds)];
  if (!ids.length) return;
  const problems = await tx.problem.findMany({
    where: { AND: [
      { id: { in: ids } },
      { skillType: { not: "LISTENING" } },
      { questionType: { notIn: listeningQuestionTypes } },
      { questions: { none: { OR: [
        { skillType: "LISTENING" },
        { type: { in: listeningQuestionTypes } },
        { metadata: { not: Prisma.AnyNull } },
      ] } } },
    ] },
    // Keep the pre-existing 200-child fail-closed limit without transferring
    // any child rows or metadata into the application process.
    select: { id: true, _count: { select: { questions: true } } },
    take: ids.length,
  });
  const returnedIds = new Set(problems.map((problem) => problem.id));
  if (problems.length !== ids.length || returnedIds.size !== ids.length || ids.some((id) => !returnedIds.has(id)) ||
      problems.some((problem) => !Number.isSafeInteger(problem._count?.questions) || problem._count.questions < 0 || problem._count.questions > MAX_QUESTION_CHILDREN)) {
    throw new ListeningLearnerUnavailableError();
  }
}

/** Require every recorded question to remain available; never silently shrink an attempt. */
export async function requireLearnerQuestionsAvailable(tx: Pick<Prisma.TransactionClient, "question" | "problem">, questionIds: readonly string[]): Promise<void> {
  if (isListeningLearnerEnabled() || questionIds.length === 0) return;
  if (questionIds.length > MAX_AVAILABILITY_IDS || questionIds.some((id) => !validAvailabilityId(id))) {
    throw new ListeningLearnerUnavailableError();
  }
  const ids = [...new Set(questionIds)];
  const questions = await tx.question.findMany({
    where: { id: { in: ids }, contentStatus: "PUBLISHED", problem: { contentStatus: "PUBLISHED" } },
    select: { id: true, problemId: true },
    take: ids.length,
  });
  const returnedIds = new Set(questions.map((question) => question.id));
  if (questions.length !== ids.length || returnedIds.size !== ids.length || ids.some((id) => !returnedIds.has(id))) {
    throw new ListeningLearnerUnavailableError();
  }
  await requireLearnerProblemsAvailable(tx, questions.map((question) => question.problemId));
}
