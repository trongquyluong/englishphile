import "server-only";

import { completeSignupWithToken } from "@/lib/auth/email-auth-service";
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
  const result = await completeSignupWithToken({
    rawToken: stringField(parsed.data, "token"),
    fullName: stringField(parsed.data, "fullName"),
    username: stringField(parsed.data, "username"),
    password: stringField(parsed.data, "password"),
    confirmPassword: stringField(parsed.data, "confirmPassword"),
    school: stringField(parsed.data, "school"),
    province: stringField(parsed.data, "province"),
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
      next: result.next,
    },
    201,
  );
}
