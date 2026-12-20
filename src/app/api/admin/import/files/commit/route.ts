import { readTextImportRequest, parseImportFiles } from "@/lib/import/request-input";
import { ImportTextLimitExceeded } from "@/lib/import/text-resource-limits";
import { NextResponse } from "next/server";
import { requireContentAdminApi } from "@/lib/auth/content-admin-api";
import { validateRequestOrigin, getOriginErrorMessage } from "@/lib/security/request-origin";
import { checkConfiguredRateLimit, RATE_LIMITS } from "@/lib/security/rate-limit";
import { importContentPackFiles } from "@/lib/content-packs/importer";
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

  // Rate limit Excel import commit: 5 imports per admin per hour (database-backed)
  const limit = await checkConfiguredRateLimit(RATE_LIMITS.CONTENT_PACK_COMMIT(user.id));
  if (limit.status !== "allowed") {
    if (limit.status === "infrastructure-error") {
      return NextResponse.json(
        { error: "Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: `Bạn đã import quá nhiều lần. Thử lại sau khoảng ${limit.retryAfterSeconds} giây.` },
      { status: 429 }
    );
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
    const result = await importContentPackFiles(files, user.id, {
      publishImmediately: body.publishImmediately === true,
      fileName: files.length === 1 ? files[0].fileName : undefined,
    });
    const importedAnyFile = result.results.some((file) => file.status === "IMPORTED");
    return NextResponse.json(result, { status: importedAnyFile ? 200 : 422 });
  } catch (error) {
    if (error instanceof ImportTextLimitExceeded) return NextResponse.json({ error: error.message }, { status: 413 });
    if (isContentAdminTransactionAuthorizationError(error)) {
      return NextResponse.json({ error: "Không có quyền truy cập." }, { status: 403 });
    }
    return NextResponse.json({ error: "Không thể hoàn tất gói dữ liệu." }, { status: 500 });
  }
}
