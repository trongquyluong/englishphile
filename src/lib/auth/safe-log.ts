import "server-only";

import { classifySafeError } from "@/lib/operations/safe-error";

export type SafeAuthLogPayload = {
  event: string;
  purpose?: string;
  outcome?: string;
  errorClass?: string;
  code?: string;
};

/**
 * Emit bounded, secret-free structured auth logs.
 * Never logs raw tokens, token digests, passwords, API keys, or full emails.
 */
export function logSafeAuthEvent(level: "info" | "warn" | "error", payload: SafeAuthLogPayload): void {
  const safe: Record<string, string> = { event: payload.event };
  if (payload.purpose) safe.purpose = payload.purpose;
  if (payload.outcome) safe.outcome = payload.outcome;
  if (payload.errorClass) safe.errorClass = payload.errorClass;
  if (payload.code) safe.code = payload.code;

  if (level === "error") console.error("[auth]", safe);
  else if (level === "warn") console.warn("[auth]", safe);
  else console.info("[auth]", safe);
}

export function logSafeAuthError(event: string, error: unknown, extra?: { purpose?: string; code?: string }): void {
  logSafeAuthEvent("error", {
    event,
    purpose: extra?.purpose,
    code: extra?.code,
    errorClass: classifySafeError(error),
  });
}
