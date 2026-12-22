export const SUBMISSION_RETRY_POLICY = {
  maxRetries: 6,
  // Limits when retry transactions may start relative to the initial attempt.
  // Prisma enforces its own transaction maxWait/timeout once a transaction starts,
  // so this is a retry-start budget rather than a hard cap on total request time.
  maxTotalMs: 4_000,
  baseDelayMs: 20,
  maxDelayMs: 250,
} as const;

type PrismaErrorLike = {
  code?: unknown;
  meta?: {
    modelName?: unknown;
    target?: unknown;
    constraint?: {
      fields?: unknown;
      name?: unknown;
    };
  };
};

function asPrismaError(error: unknown): PrismaErrorLike | null {
  if (!error || typeof error !== "object") return null;
  return error as PrismaErrorLike;
}

export function isSerializationFailureError(error: unknown): boolean {
  return asPrismaError(error)?.code === "P2034";
}

export function isUniqueConstraintError(error: unknown): boolean {
  return asPrismaError(error)?.code === "P2002";
}

function normalizedTargets(meta: PrismaErrorLike["meta"]): string[] {
  if (!meta) return [];
  if (Array.isArray(meta.target)) {
    return meta.target.filter((entry): entry is string => typeof entry === "string");
  }
  if (typeof meta.target === "string") {
    return [meta.target];
  }
  if (Array.isArray(meta.constraint?.fields)) {
    return meta.constraint.fields.filter((entry): entry is string => typeof entry === "string");
  }
  if (typeof meta.constraint?.name === "string") {
    return [meta.constraint.name];
  }
  return [];
}

/**
 * Matches only P2002 conflicts on Submission's primary key (`id` / `Submission_pkey`).
 * Other P2002 violations (e.g. UserProblemStatus or unrelated constraints) return false.
 */
export function isSubmissionPrimaryKeyConflict(error: unknown): boolean {
  const prismaError = asPrismaError(error);
  if (!prismaError || prismaError.code !== "P2002") return false;
  const meta = prismaError.meta;
  if (!meta) return false;
  if (typeof meta.modelName === "string" && meta.modelName !== "Submission") {
    return false;
  }
  const targets = normalizedTargets(meta);
  if (targets.length !== 1) return false;
  return targets[0] === "id" || targets[0] === "Submission_pkey";
}

/**
 * Matches P2002 conflicts on UserProblemStatus(userId, problemId), which can occur
 * when two distinct submissions by the same user race to create the first progress row.
 */
export function isUserProblemStatusUniqueConflict(error: unknown): boolean {
  const prismaError = asPrismaError(error);
  if (!prismaError || prismaError.code !== "P2002") return false;
  const meta = prismaError.meta;
  if (!meta) return false;
  if (typeof meta.modelName === "string" && meta.modelName !== "UserProblemStatus") {
    return false;
  }
  const targets = normalizedTargets(meta);
  if (targets.length === 1 && targets[0] === "UserProblemStatus_userId_problemId_key") {
    return true;
  }
  if (targets.length === 2) {
    const set = new Set(targets);
    return set.has("userId") && set.has("problemId");
  }
  return false;
}

export function computeRetryBackoffMs(
  retryIndex: number,
  remainingMs: number,
  options?: {
    baseDelayMs?: number;
    maxDelayMs?: number;
    random?: () => number;
  },
): number {
  if (remainingMs <= 0) return 0;
  const baseDelayMs = options?.baseDelayMs ?? SUBMISSION_RETRY_POLICY.baseDelayMs;
  const maxDelayMs = options?.maxDelayMs ?? SUBMISSION_RETRY_POLICY.maxDelayMs;
  const random = options?.random ?? Math.random;
  const ceiling = Math.min(maxDelayMs, baseDelayMs * 2 ** retryIndex);
  const jittered = Math.max(1, Math.floor(random() * ceiling) + 1);
  return Math.min(remainingMs, jittered);
}
