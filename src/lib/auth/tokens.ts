import "server-only";

import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { CleanupOperationResult } from "@/lib/security/cleanup-core";

const RAW_TOKEN_BYTES = 32;
const AUTH_TOKEN_CLEANUP_BATCH = 500;
const CONSUMED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export function generateRawAuthToken(): string {
  return crypto.randomBytes(RAW_TOKEN_BYTES).toString("base64url");
}

export function hashAuthToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function isPlausibleRawAuthToken(value: unknown): value is string {
  return typeof value === "string" && value.length >= 32 && value.length <= 128 && /^[A-Za-z0-9_-]+$/.test(value);
}

/**
 * Bounded cleanup for expired or long-consumed/invalidated auth tokens.
 */
export async function cleanupExpiredAuthTokens(now: Date = new Date()): Promise<CleanupOperationResult> {
  const retentionCutoff = new Date(now.getTime() - CONSUMED_RETENTION_MS);

  try {
    const deleted = await prisma.$executeRaw`
      DELETE FROM "AuthToken"
      WHERE "id" IN (
        SELECT "id"
        FROM "AuthToken"
        WHERE "expiresAt" < ${now}
           OR ("consumedAt" IS NOT NULL AND "consumedAt" < ${retentionCutoff})
           OR ("invalidatedAt" IS NOT NULL AND "invalidatedAt" < ${retentionCutoff})
        ORDER BY "expiresAt" ASC
        LIMIT ${AUTH_TOKEN_CLEANUP_BATCH}
      )
      AND (
        "expiresAt" < ${now}
        OR ("consumedAt" IS NOT NULL AND "consumedAt" < ${retentionCutoff})
        OR ("invalidatedAt" IS NOT NULL AND "invalidatedAt" < ${retentionCutoff})
      )
    `;
    return { status: "success", affected: Number(deleted) };
  } catch {
    return { status: "infrastructure-error" };
  }
}
