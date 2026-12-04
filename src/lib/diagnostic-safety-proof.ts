import "server-only";

import { createHmac } from "node:crypto";
import { getAuthSecret } from "@/lib/config";
import { signaturesMatch } from "@/lib/security/signature";

const DOMAIN = "englishphile:diagnostic-safety:v1\0";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
      .map(([key, child]) => [key, canonical(child)]));
  }
  return value;
}

export function signDiagnosticSafety(payload: unknown): string {
  const normalized: unknown = JSON.parse(JSON.stringify(payload));
  return createHmac("sha256", getAuthSecret()).update(DOMAIN).update(JSON.stringify(canonical(normalized))).digest("base64url");
}

export function verifyDiagnosticSafety(payload: unknown, proof: unknown): boolean {
  if (!proof || typeof proof !== "object" || Array.isArray(proof)) return false;
  const object = proof as Record<string, unknown>;
  if (object.version !== 1 || typeof object.signature !== "string") return false;
  try {
    return signaturesMatch(signDiagnosticSafety(payload), object.signature);
  } catch {
    return false;
  }
}
