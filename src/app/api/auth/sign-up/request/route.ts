import "server-only";

import { requestSignupVerification } from "@/lib/auth/email-auth-service";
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
  const result = await requestSignupVerification({
    email: stringField(parsed.data, "email"),
    next: stringField(parsed.data, "next") || undefined,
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

  return authJson(
    {
      ok: true,
      message: result.message,
      maskedEmail: result.maskedEmail,
      cooldownSeconds: result.cooldownSeconds,
      next: result.next,
    },
    200,
  );
}
