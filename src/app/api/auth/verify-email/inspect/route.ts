import "server-only";

import { inspectAuthToken } from "@/lib/auth/email-auth-service";
import {
  authJson,
  getAuthRequestSourceKey,
  parseBoundedAuthJson,
  requireValidAuthOrigin,
  stringField,
} from "@/lib/auth/request-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = await requireValidAuthOrigin();
  if (originError) return originError;

  const parsed = await parseBoundedAuthJson(request);
  if (!parsed.ok) return parsed.response;

  const sourceKey = await getAuthRequestSourceKey();
  const result = await inspectAuthToken({
    rawToken: stringField(parsed.data, "token"),
    expectedPurposes: ["SIGNUP_VERIFY", "EXISTING_ACCOUNT_VERIFY"],
    sourceKey,
  });

  if (!result.ok) {
    return authJson(
      {
        ok: false,
        code: result.code,
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      },
      result.status,
    );
  }

  if (!result.valid) {
    return authJson({ ok: true, valid: false, reason: result.reason }, 200);
  }

  return authJson(
    {
      ok: true,
      valid: true,
      purpose: result.purpose,
      maskedEmail: result.maskedEmail,
      next: result.next,
    },
    200,
  );
}
