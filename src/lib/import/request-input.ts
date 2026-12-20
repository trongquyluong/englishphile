import { readBoundedRequestBytes, RequestBodyLimitExceeded } from "@/lib/security/request-body";
import {
  MAX_FILE_SIZE_BYTES, MAX_TEXT_IMPORT_FILES, MAX_TEXT_IMPORT_REQUEST_BYTES, MAX_TEXT_IMPORT_TOTAL_FILE_BYTES,
} from "@/lib/import/resource-limits";
import { assertImportFileSize, ImportTextLimitExceeded, isImportFileName, parseBoundedImportJson } from "@/lib/import/text-resource-limits";

export async function readTextImportRequest(request: Request) {
  try {
    const bytes = await readBoundedRequestBytes(request, MAX_TEXT_IMPORT_REQUEST_BYTES);
    const body = parseBoundedImportJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes), MAX_FILE_SIZE_BYTES);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new SyntaxError();
    return { ok: true as const, body: body as Record<string, unknown> };
  } catch (error) {
    const tooLarge = error instanceof RequestBodyLimitExceeded || error instanceof ImportTextLimitExceeded;
    return {
      ok: false as const,
      status: tooLarge ? 413 : 400,
      message: tooLarge ? "Yêu cầu import vượt giới hạn dữ liệu." : "Dữ liệu import không hợp lệ.",
    };
  }
}

export function parseImportFiles(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return null;
  if (value.length > MAX_TEXT_IMPORT_FILES) throw new ImportTextLimitExceeded("Mỗi lần chỉ được chọn tối đa 24 file.");
  const files: { fileName: string; content: string }[] = [];
  let totalBytes = 0;
  for (const item of value) {
    const fileName = typeof item?.fileName === "string" ? item.fileName.trim() : "";
    const content = item?.content;
    if (!isImportFileName(fileName) || typeof content !== "string" || !content.trim()) return null;
    assertImportFileSize(content);
    totalBytes += Buffer.byteLength(content, "utf8");
    if (totalBytes > MAX_TEXT_IMPORT_TOTAL_FILE_BYTES) throw new ImportTextLimitExceeded("Tổng kích thước file vượt 3 MiB.");
    files.push({ fileName, content });
  }
  return files;
}
