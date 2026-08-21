import { assertEvidencePathnameMatchesMime } from "@/lib/listening-review/evidence-policy";
import type { EvidenceMimeType } from "@/lib/listening-review/types";

export interface PrivateEvidenceStore {
  read(input: {
    pathname: string;
    useCache: false;
  }): Promise<{
    stream: ReadableStream<Uint8Array>;
    contentType: string;
    size: number;
  } | null>;
  delete(pathname: string): Promise<void>;
}

export type FakePrivateEvidenceEntry = Readonly<{
  pathname: string;
  contentType: EvidenceMimeType;
  bytes: Uint8Array;
}>;

type StoredEvidenceEntry = {
  contentType: EvidenceMimeType;
  bytes: Uint8Array;
};

export function createFakePrivateEvidenceStore(
  initialEntries: readonly FakePrivateEvidenceEntry[] = [],
): PrivateEvidenceStore {
  const entries = new Map<string, StoredEvidenceEntry>();
  for (const entry of initialEntries) {
    assertEvidencePathnameMatchesMime(entry.pathname, entry.contentType);
    if (!(entry.bytes instanceof Uint8Array) || entries.has(entry.pathname)) {
      throw new Error("Kho bằng chứng riêng tư không hợp lệ.");
    }
    entries.set(entry.pathname, {
      contentType: entry.contentType,
      bytes: entry.bytes.slice(),
    });
  }

  return {
    async read(input) {
      assertEvidencePathnameMatchesMime(input.pathname, pathnameContentType(input.pathname));
      const entry = entries.get(input.pathname);
      if (!entry) return null;
      const bytes = entry.bytes.slice();
      return {
        stream: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
        contentType: entry.contentType,
        size: bytes.byteLength,
      };
    },
    async delete(pathname) {
      assertEvidencePathnameMatchesMime(pathname, pathnameContentType(pathname));
      entries.delete(pathname);
    },
  };
}

function pathnameContentType(pathname: string): EvidenceMimeType {
  if (pathname.endsWith(".png")) return "image/png";
  if (pathname.endsWith(".jpg")) return "image/jpeg";
  if (pathname.endsWith(".webp")) return "image/webp";
  if (pathname.endsWith(".txt")) return "text/plain";
  if (pathname.endsWith(".json")) return "application/json";
  if (pathname.endsWith(".mp4")) return "video/mp4";
  if (pathname.endsWith(".webm")) return "video/webm";
  throw new Error("Đường dẫn bằng chứng riêng tư không hợp lệ.");
}
