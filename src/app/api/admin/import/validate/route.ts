import { readTextImportRequest } from "@/lib/import/request-input";
import { assertImportFileSize, ImportTextLimitExceeded } from "@/lib/import/text-resource-limits";
import { NextResponse } from "next/server";
import { validateCsvRows } from "@/lib/import/csv-importer";
import { validateJsonImport } from "@/lib/import/json-importer";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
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
  const limit = await checkConfiguredRateLimit(RATE_LIMITS.IMPORT_VALIDATE(user.id));
  if (limit.status !== "allowed") {
    if (limit.status === "infrastructure-error") {
      return NextResponse.json({ error: "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau." }, { status: 503 });
    }
    return NextResponse.json({ error: `Bạn kiểm tra dữ liệu quá nhanh. Hãy đợi ${limit.retryAfterSeconds} giây rồi thử lại.` }, { status: 429 });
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

  const plan = body.importType === "CSV" ? await validateCsvRows(body.content) : await validateJsonImport(body.content);
  return NextResponse.json(plan);
}
