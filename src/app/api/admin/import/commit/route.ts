import { readTextImportRequest } from "@/lib/import/request-input";
import { assertImportFileSize, ImportTextLimitExceeded } from "@/lib/import/text-resource-limits";
import { NextResponse } from "next/server";
import { importCsvRows } from "@/lib/import/csv-importer";
import { importJsonPayload } from "@/lib/import/json-importer";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { isContentAdminTransactionAuthorizationError } from "@/lib/auth/content-admin-transaction";

export async function POST(request: Request) {
  const authorization = await requireContentAdminApi();
  if (!authorization.authorized) return authorization.response;

  // Validate request origin (CSRF protection)
  const originCheck = await validateRequestOrigin();
  if (!originCheck.valid) {
    return NextResponse.json({ error: getOriginErrorMessage() }, { status: 403 });
  }

  const user = authorization.user;
  const limit = await checkConfiguredRateLimit(RATE_LIMITS.IMPORT_COMMIT(user.id));
  if (limit.status !== "allowed") {
    if (limit.status === "infrastructure-error") {
      return NextResponse.json({ error: "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau." }, { status: 503 });
    }
    return NextResponse.json({ error: `Bạn import quá nhanh. Hãy đợi ${limit.retryAfterSeconds} giây rồi thử lại.` }, { status: 429 });
  }

  const input = await readTextImportRequest(request);
  if (!input.ok) return NextResponse.json({ error: input.message }, { status: input.status });
  const { body } = input;

  if (typeof body.content !== "string" || !body.content.trim()) {
    return NextResponse.json({ error: "Nội dung import đang trống." }, { status: 400 });
  }

  try {
    assertImportFileSize(body.content);
  } catch (error) {
    if (!(error instanceof ImportTextLimitExceeded)) throw error;
    return NextResponse.json({ error: error.message }, { status: 413 });
  }

  try {
    const result =
      body.importType === "CSV"
        ? await importCsvRows(body.content, user.id, { publishImmediately: body.publishImmediately === true })
        : await importJsonPayload(body.content, user.id, { publishImmediately: body.publishImmediately === true });
    return NextResponse.json(result, { status: result.status === "FAILED" ? 422 : 200 });
  } catch (error) {
    if (isContentAdminTransactionAuthorizationError(error)) {
      return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
    }
    return NextResponse.json({ error: "Không thể commit dữ liệu import." }, { status: 500 });
  }
}
