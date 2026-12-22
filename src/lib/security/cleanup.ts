import "server-only";

import { prisma } from "@/lib/prisma";
import { cleanupExpiredAuthTokens } from "@/lib/auth/tokens";
import { cleanupExpiredAccessGrants } from "@/lib/security/access-grant";
import { createSecurityCleanupOrchestrator } from "@/lib/security/cleanup-core";
import { cleanupExpiredRateLimits } from "@/lib/security/rate-limit";
import { cleanupWritingReservations } from "@/lib/security/writing-quota";

const executeSecurityCleanup = createSecurityCleanupOrchestrator({
  rateLimits: cleanupExpiredRateLimits,
  accessGrants: cleanupExpiredAccessGrants,
  writingReservations: cleanupWritingReservations,
  authTokens: cleanupExpiredAuthTokens,
  authSessions: async () => {
    const affected = await prisma.$executeRaw`
      DELETE FROM "AuthSession" WHERE "tokenHash" IN (
        SELECT "tokenHash" FROM "AuthSession"
        WHERE "expiresAt" <= timezone('UTC', clock_timestamp())
        ORDER BY "expiresAt" LIMIT 1000 FOR UPDATE SKIP LOCKED
      )
    `;
    return { status: "success", affected };
  },
});

export function runSecurityCleanup() {
  return executeSecurityCleanup();
}
