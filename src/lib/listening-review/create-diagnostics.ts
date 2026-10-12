/** Deliberately carries no command, account, session, resource or error payload. */
export const CREATE_DIAGNOSTIC_STAGES = [
  "CLIENT_SUBMISSION", "SERVER_ACTION_ENTRY", "ADMIN_AUTHORIZATION", "INPUT_VALIDATION",
  "CANONICAL_PACK_LOOKUP", "SNAPSHOT_SHA", "EIGHT_QUESTION_VALIDATION", "SNAPSHOT_CONSTRUCTION",
  "TRANSACTION_START", "IDEMPOTENCY_LOOKUP", "IDEMPOTENCY_WRITE", "SESSION_CREATION",
  "IDEMPOTENCY_COMPLETION", "TRANSACTION_COMMIT", "RETURNED_RESULT",
] as const;

export type CreateDiagnosticStage = (typeof CREATE_DIAGNOSTIC_STAGES)[number];
const SNAPSHOT_SHA_CANDIDATE_SOURCES = [
  "EXPLICIT_OPTION", "PLATFORM_GIT_SHA", "DEPLOYMENT_FALLBACK", "LOCAL_GIT",
] as const;
const SNAPSHOT_SHA_PRESENCE = ["PRESENT", "ABSENT"] as const;
const SNAPSHOT_SHA_FORMAT = ["VALID_FORMAT", "INVALID_FORMAT"] as const;
const SNAPSHOT_SHA_DECISION = ["ACCEPTED", "REJECTED"] as const;
const SNAPSHOT_SHA_REJECTION_REASONS = ["ABSENT", "INVALID_FORMAT", "LOWER_PRECEDENCE", "GIT_UNAVAILABLE"] as const;

export type SnapshotShaCandidateSource = (typeof SNAPSHOT_SHA_CANDIDATE_SOURCES)[number];
export type SnapshotShaCandidatePresence = (typeof SNAPSHOT_SHA_PRESENCE)[number];
export type SnapshotShaCandidateFormat = (typeof SNAPSHOT_SHA_FORMAT)[number];
export type SnapshotShaCandidateDecision = (typeof SNAPSHOT_SHA_DECISION)[number];
export type SnapshotShaCandidateRejectionReason = (typeof SNAPSHOT_SHA_REJECTION_REASONS)[number];
export type SnapshotShaCandidateDiagnostic = {
  source: SnapshotShaCandidateSource;
  presence: SnapshotShaCandidatePresence;
  format?: SnapshotShaCandidateFormat;
  decision: SnapshotShaCandidateDecision;
  reason?: SnapshotShaCandidateRejectionReason;
};
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const ERROR_CLASSES = new Set([
  "Error", "TypeError", "CanonicalListeningSnapshotError", "ListeningReviewServiceError",
  "ContentAdminTransactionAuthorizationError", "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError", "PrismaClientInitializationError", "PrismaClientValidationError",
]);
const ERROR_CODES = new Set([
  "ENOENT", "EACCES", "ENOTDIR", "AUTHORIZATION_DENIED", "IDEMPOTENCY_CONFLICT",
  "SNAPSHOT_UNAVAILABLE", "DEPENDENCY_FAILURE", "P1000", "P1001", "P1002", "P1003",
  "P1008", "P1010", "P1011", "P1012", "P1017", "P2002", "P2003", "P2021", "P2022", "P2024", "P2028",
]);

function safeError(error: unknown): { errorClass: string; errorCode?: string } {
  try {
    const name = error instanceof Error ? error.name : undefined;
    const code = error && typeof error === "object" ? Object.getOwnPropertyDescriptor(error, "code")?.value : undefined;
    return {
      errorClass: typeof name === "string" && ERROR_CLASSES.has(name) ? name : "UnknownError",
      ...(typeof code === "string" && ERROR_CODES.has(code) ? { errorCode: code } : {}),
    };
  } catch {
    return { errorClass: "UnknownError" };
  }
}

export function createListeningCreateDiagnostics(options: {
  correlationId?: unknown;
  sink?: (line: string) => void;
  defer?: boolean;
} = {}) {
  let correlationId = typeof options.correlationId === "string" && UUID.test(options.correlationId)
    ? options.correlationId.toLowerCase() : globalThis.crypto.randomUUID();
  const enabled = typeof window !== "undefined" || process.env.VERCEL_ENV === "preview";
  const sink = options.sink ?? ((line: string) => { if (enabled) console.info(line); });
  let failed = false;
  let deferred = options.defer === true;
  const pending: Array<Record<string, unknown>> = [];

  function write(entry: Record<string, unknown>) {
    try { sink(JSON.stringify({ ...entry, correlationId })); } catch { /* observational only */ }
  }

  function bindCorrelation(value: unknown): void {
    if (!deferred) return;
    if (typeof value === "string" && UUID.test(value)) correlationId = value.toLowerCase();
    deferred = false;
    for (const entry of pending.splice(0)) write(entry);
  }

  function emit(stage: CreateDiagnosticStage, success: boolean, error?: unknown): void {
    if (!(CREATE_DIAGNOSTIC_STAGES as readonly string[]).includes(stage)) return;
    try {
      const entry = {
        timestamp: new Date().toISOString(), stage, success,
        ...(!success ? safeError(error) : {}),
      };
      if (deferred) pending.push(entry);
      else write(entry);
    } catch {
      // Diagnostics must not participate in authorization or transaction outcomes.
    }
  }

  /**
   * The provenance receipt intentionally bypasses the normal correlation and
   * timestamp envelope. It is allowlisted to fixed enums so it can never carry
   * a SHA candidate, a SHA-derived value, or request/user metadata.
   */
  function emitSnapshotShaCandidate(entry: SnapshotShaCandidateDiagnostic): void {
    const sourceValid = (SNAPSHOT_SHA_CANDIDATE_SOURCES as readonly string[]).includes(entry.source);
    const presenceValid = (SNAPSHOT_SHA_PRESENCE as readonly string[]).includes(entry.presence);
    const decisionValid = (SNAPSHOT_SHA_DECISION as readonly string[]).includes(entry.decision);
    const formatValid = entry.format === undefined || (SNAPSHOT_SHA_FORMAT as readonly string[]).includes(entry.format);
    const reasonValid = entry.reason === undefined || (SNAPSHOT_SHA_REJECTION_REASONS as readonly string[]).includes(entry.reason);
    if (!sourceValid || !presenceValid || !decisionValid || !formatValid || !reasonValid) return;

    const structurallyValid = entry.presence === "PRESENT"
      ? entry.format === "VALID_FORMAT"
        ? (entry.decision === "ACCEPTED" ? entry.reason === undefined : entry.reason === "LOWER_PRECEDENCE")
        : entry.decision === "REJECTED" && entry.reason === "INVALID_FORMAT"
      : entry.format === undefined
        && entry.decision === "REJECTED"
        && (entry.reason === "ABSENT" || entry.reason === "GIT_UNAVAILABLE");
    if (!structurallyValid) return;

    try {
      sink(JSON.stringify({
        source: entry.source,
        presence: entry.presence,
        ...(entry.format ? { format: entry.format } : {}),
        decision: entry.decision,
        ...(entry.reason ? { reason: entry.reason } : {}),
      }));
    } catch {
      // Diagnostics must not participate in resolver outcomes.
    }
  }

  function failure(stage: CreateDiagnosticStage, error: unknown): void {
    if (failed) return;
    failed = true;
    emit(stage, false, error);
  }

  async function run<T>(stage: CreateDiagnosticStage, operation: () => Promise<T>): Promise<T> {
    try {
      const result = await operation();
      emit(stage, true);
      return result;
    } catch (error) {
      failure(stage, error);
      throw error;
    }
  }

  return { get correlationId() { return correlationId; }, bindCorrelation, emit, emitSnapshotShaCandidate, failure, run };
}

export type ListeningCreateDiagnostics = ReturnType<typeof createListeningCreateDiagnostics>;
