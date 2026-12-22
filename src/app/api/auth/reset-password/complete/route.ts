import "server-only";

import { completePasswordReset } from "@/lib/auth/email-auth-service";
import {
  authJson,
  getAuthRequestSourceKey,
  parseBoundedAuthJson,
  requireValidAuthOrigin,
  stringField,
} from "@/lib/auth/request-context";
import { clearSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = await requireValidAuthOrigin();
  if (originError) return originError;

  const parsed = await parseBoundedAuthJson(request);
  if (!parsed.ok) return parsed.response;

  const sourceKey = await getAuthRequestSourceKey();
  const result = await completePasswordReset({
    rawToken: stringField(parsed.data, "token"),
    password: stringField(parsed.data, "password"),
    confirmPassword: stringField(parsed.data, "confirmPassword"),
    sourceKey,
  });

  if (!result.ok) {
    return authJson(
      {
        ok: false,
        code: result.code,
        field: result.field,
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      },
      result.status,
    );
  }

  // Clear any active browser session cookie immediately alongside DB sessionVersion bump.
  await clearSession();

  return authJson({ ok: true }, 200);
}
