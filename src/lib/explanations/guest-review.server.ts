import "server-only";

import { createHmac } from "node:crypto";
import { z } from "zod";
import { getAuthSecret } from "@/lib/config";
import { decodeCanonicalBase64Url, signaturesMatch } from "@/lib/security/signature";

const guestReview = z.strictObject({
  practiceId: z.string().regex(/^[a-f0-9]{32}$/),
  revision: z.string().regex(/^[a-f0-9]{24}$/),
  expiresAt: z.number().int().positive(),
});

function sign(payload: string) {
  return createHmac("sha256", getAuthSecret()).update("gym-guest-review-v1:").update(payload).digest("base64url");
}

export function issueGuestReviewToken(practiceId: string, revision: string, now = Date.now()) {
  const claims = { practiceId, revision, expiresAt: now + 24 * 60 * 60 * 1000 };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return payload + "." + sign(payload);
}

export function readGuestReviewToken(token: string, now = Date.now()) {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const buffer = decodeCanonicalBase64Url(payload, 256);
  if (!buffer || !signaturesMatch(sign(payload), signature)) return null;
  try {
    const claims = guestReview.safeParse(JSON.parse(buffer.toString("utf8")));
    return claims.success && claims.data.expiresAt > now ? claims.data : null;
  } catch {
    return null;
  }
}
