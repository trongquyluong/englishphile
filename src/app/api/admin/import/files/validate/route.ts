import { readTextImportRequest, parseImportFiles } from "@/lib/import/request-input";
import { ImportTextLimitExceeded } from "@/lib/import/text-resource-limits";
import { NextResponse } from "next/server";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { validateContentPackFiles } from "@/lib/content-packs/importer";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const authorization = await requireContentAdminApi();
  if (!authorization.authorized) return authorization.response;

  // Validate request origin (CSRF protection)
  const originCheck = await validateRequestOrigin();
  if (!originCheck.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }

  const user = authorization.user;
  const limit = await checkConfiguredRateLimit(RATE_LIMITS.CONTENT_PACK_VALIDATE(user.id));
  if (limit.status !== "allowed") {
    if (limit.status === "infrastructure-error") {
      return NextResponse.json({ error: "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau." }, { status: 503 });
    }
    return NextResponse.json({ error: `Bạn kiểm tra file quá nhanh. Hãy đợi ${limit.retryAfterSeconds} giây rồi thử lại.` }, { status: 429 });
  }

  const input = await readTextImportRequest(request);
  if (!input.ok) return NextResponse.json({ error: input.message }, { status: input.status });
  const { body } = input;
  let files: ReturnType<typeof parseImportFiles>;
  try {
    files = parseImportFiles(body.files);
  } catch (error) {
    if (!(error instanceof ImportTextLimitExceeded)) throw error;
    return NextResponse.json({ error: error.message }, { status: 413 });
  }
  if (!files) return NextResponse.json({ error: "Chưa có file JSON/CSV hợp lệ." }, { status: 400 });

  try {
    return NextResponse.json(await validateContentPackFiles(files));
  } catch (error) {
    if (error instanceof ImportTextLimitExceeded) return NextResponse.json({ error: error.message }, { status: 413 });
    throw error;
  }
}
