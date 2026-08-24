import "server-only";

import { del, get } from "@vercel/blob";

import { assertEvidencePathnameMatchesMime } from "@/lib/listening-review/evidence-policy";
import type { PrivateEvidenceStore } from "@/lib/listening-review/evidence-store";
import type { EvidenceMimeType } from "@/lib/listening-review/types";

const STORE_UNAVAILABLE_MESSAGE = "Kho bằng chứng tạm thời không khả dụng.";

export class EvidenceStoreUnavailableError extends Error {
  constructor() {
    super(STORE_UNAVAILABLE_MESSAGE);
    this.name = "EvidenceStoreUnavailableError";
  }
}

function pathnameMimeType(pathname: string): EvidenceMimeType {
  if (pathname.endsWith(".png")) return "image/png";
  if (pathname.endsWith(".jpg")) return "image/jpeg";
  if (pathname.endsWith(".webp")) return "image/webp";
  if (pathname.endsWith(".txt")) return "text/plain";
  if (pathname.endsWith(".json")) return "application/json";
  if (pathname.endsWith(".mp4")) return "video/mp4";
  if (pathname.endsWith(".webm")) return "video/webm";
  throw new Error("Đường dẫn bằng chứng riêng tư không hợp lệ.");
}

function assertServerPathname(pathname: string): void {
  assertEvidencePathnameMatchesMime(pathname, pathnameMimeType(pathname));
}

function unavailable(action: "read" | "delete"): never {
  console.error({ action, errorClass: "BLOB_SDK_ERROR" });
  throw new EvidenceStoreUnavailableError();
}

export function createVercelPrivateEvidenceStore(): PrivateEvidenceStore {
  return {
    async read(input) {
      if (input.useCache !== false) throw new Error("Yêu cầu đọc bằng chứng riêng tư không hợp lệ.");
      assertServerPathname(input.pathname);
      try {
        const result = await get(input.pathname, {
          access: "private",
          useCache: false,
        });
        if (result === null) return null;
        if (result.statusCode !== 200
          || result.blob.pathname !== input.pathname
          || !(result.stream instanceof ReadableStream)
          || typeof result.blob.contentType !== "string"
          || !Number.isSafeInteger(result.blob.size)
          || result.blob.size < 0) {
          return unavailable("read");
        }
        assertEvidencePathnameMatchesMime(input.pathname, result.blob.contentType);
        return {
          stream: result.stream,
          contentType: result.blob.contentType,
          size: result.blob.size,
        };
      } catch (error) {
        if (error instanceof EvidenceStoreUnavailableError) throw error;
        return unavailable("read");
      }
    },
    async delete(pathname) {
      assertServerPathname(pathname);
      try {
        await del(pathname);
      } catch {
        unavailable("delete");
      }
    },
  };
}
