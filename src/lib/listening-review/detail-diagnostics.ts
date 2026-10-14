/** Temporary, Preview-only detail-page trace. It carries no request or error payload. */
export const DETAIL_DIAGNOSTIC_STAGES = [
  "DETAIL_ROUTE_PARAMETER",
  "DETAIL_ADMIN_AUTHORIZATION",
  "DETAIL_DRAFT_SESSION_LOOKUP",
  "DETAIL_SNAPSHOT_REVIEWER_STATE",
  "DETAIL_VIEW_MODEL",
  "DETAIL_RSC_SERIALIZATION",
  "DETAIL_RSC_RENDER",
] as const;

export type DetailDiagnosticStage = (typeof DETAIL_DIAGNOSTIC_STAGES)[number];

const STAGE_REASONS = {
  DETAIL_ROUTE_PARAMETER: ["ROUTE_PARAMETER_FAILED"],
  DETAIL_ADMIN_AUTHORIZATION: ["FEATURE_UNAVAILABLE", "ADMIN_AUTHORIZATION_FAILED"],
  DETAIL_DRAFT_SESSION_LOOKUP: ["CANONICAL_SOURCE_READ_FAILED", "SESSION_READ_FAILED", "SESSION_INVALID"],
  DETAIL_SNAPSHOT_REVIEWER_STATE: ["SNAPSHOT_REVIEWER_STATE_FAILED"],
  DETAIL_VIEW_MODEL: ["VIEW_MODEL_FAILED"],
  DETAIL_RSC_SERIALIZATION: ["RSC_PROPS_FAILED", "RSC_SERIALIZATION_FAILED"],
  DETAIL_RSC_RENDER: ["RSC_RENDER_FAILED"],
} as const satisfies Record<DetailDiagnosticStage, readonly string[]>;

export type DetailDiagnosticReason = (typeof STAGE_REASONS)[DetailDiagnosticStage][number];

export function createListeningDetailDiagnostics(options: { sink?: (line: string) => void } = {}) {
  let correlationSuffix: string | null = null;
  try {
    if (typeof window === "undefined" && process.env.VERCEL_ENV === "preview") {
      correlationSuffix = globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 16);
    }
  } catch {
    // Diagnostic initialization cannot change the page outcome.
  }
  const sink = options.sink ?? ((line: string) => console.info(line));

  function validStage(stage: DetailDiagnosticStage): boolean {
    return (DETAIL_DIAGNOSTIC_STAGES as readonly string[]).includes(stage);
  }

  function write(stage: DetailDiagnosticStage, success: boolean, reason?: DetailDiagnosticReason): void {
    if (correlationSuffix === null || !validStage(stage)) return;
    if (!success && (!reason || !(STAGE_REASONS[stage] as readonly string[]).includes(reason))) return;
    try {
      sink(JSON.stringify({ correlationSuffix, stage, success, ...(!success ? { reason } : {}) }));
    } catch {
      // Logging is observational and cannot change the page outcome.
    }
  }

  function success(stage: DetailDiagnosticStage): void {
    write(stage, true);
  }

  function failure(stage: DetailDiagnosticStage, reason: DetailDiagnosticReason): void {
    write(stage, false, reason);
  }

  async function run<T>(stage: DetailDiagnosticStage, reason: DetailDiagnosticReason, operation: () => Promise<T>): Promise<T> {
    try {
      const result = await operation();
      success(stage);
      return result;
    } catch (error) {
      failure(stage, reason);
      throw error;
    }
  }

  return { success, failure, run };
}

export type ListeningDetailDiagnostics = ReturnType<typeof createListeningDetailDiagnostics>;
