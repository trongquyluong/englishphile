import "server-only";

import { createHmac } from "node:crypto";
import { z } from "zod";
import { getAuthSecret } from "@/lib/config";
import { decodeCanonicalBase64Url, signaturesMatch } from "@/lib/security/signature";
import { mistakeId } from "./contracts";

const fingerprint = z.string().regex(/^[a-f0-9]{64}$/);
const expiresAt = z.number().int().positive();
const drill = z.strictObject({
  expiresAt, questions: z.array(z.tuple([mistakeId, z.number().int().positive(), fingerprint])).min(1).max(10),
  includeUpcoming: z.literal(true).optional(),
});
const receipt = z.strictObject({
  expiresAt, questions: z.array(z.tuple([mistakeId, fingerprint])).min(1).max(10),
});
type Purpose = "take" | "review";

function sign(userId: string, purpose: Purpose, payload: string) {
  return createHmac("sha256", getAuthSecret())
    .update(JSON.stringify(["mistake-drill-v1", userId, purpose, payload])).digest("base64url");
}

function read<T>(userId: string, token: string, purpose: Purpose, shape: z.ZodType<T & { expiresAt: number }>, now: Date) {
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const buffer = decodeCanonicalBase64Url(payload, 2200);
  if (!buffer || !signaturesMatch(sign(userId, purpose, payload), signature)) return null;
  try {
    const claims = shape.safeParse(JSON.parse(buffer.toString("utf8")));
    return claims.success && claims.data.expiresAt > now.getTime() ? claims.data : null;
  } catch {
    return null;
  }
}

function issue(userId: string, purpose: Purpose, claims: z.infer<typeof drill> | z.infer<typeof receipt>) {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return payload + "." + sign(userId, purpose, payload);
}

export function mistakeContentFingerprint(contentHash: string) {
  return createHmac("sha256", getAuthSecret()).update("mistake-drill-content-v1:" + contentHash).digest("hex");
}

export function issueDrill(userId: string, questions: z.infer<typeof drill>["questions"], now: Date, includeUpcoming: boolean) {
  return issue(userId, "take", {
    questions, expiresAt: now.getTime() + 60 * 60_000, ...(includeUpcoming ? { includeUpcoming: true } : {}),
  });
}

export function readDrill(userId: string, token: string, now: Date) {
  return read(userId, token, "take", drill, now);
}

export function issueDrillReceipt(userId: string, questions: z.infer<typeof receipt>["questions"], now: Date) {
  return issue(userId, "review", { questions, expiresAt: now.getTime() + 24 * 60 * 60_000 });
}

export function permitsDrillExplanation(userId: string, token: string, entryId: string, contentHash: string) {
  const claims = read(userId, token, "review", receipt, new Date());
  return Boolean(claims?.questions.some(([id, hash]) => id === entryId && hash === mistakeContentFingerprint(contentHash)));
}
