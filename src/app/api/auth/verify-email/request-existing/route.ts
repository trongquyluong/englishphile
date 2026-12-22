import "server-only";

import { requestExistingAccountVerification } from "@/lib/auth/email-auth-service";
import {
  authJson,
  getAuthRequestSourceKey,
  parseBoundedAuthJson,
  requireValidAuthOrigin,
  stringField,
} from "@/lib/auth/request-context";
import { getCurrentUser } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const originError = await requireValidAuthOrigin();
  if (originError) return originError;

  const user = await getCurrentUser();
  if (!user) {
    return authJson(
      { ok: false, code: "UNAUTHORIZED", message: "Vui lòng đăng nhập để thực hiện thao tác này." },
      401,
    );
  }

  const parsed = await parseBoundedAuthJson(request);
  if (!parsed.ok) return parsed.response;

  const sourceKey = await getAuthRequestSourceKey();
  const result = await requestExistingAccountVerification({
    userId: user.id,
    currentPassword: stringField(parsed.data, "currentPassword"),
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
    },
    200,
  );
}
