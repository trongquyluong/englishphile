import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const blobSdk = vi.hoisted(() => ({
  del: vi.fn(),
  get: vi.fn(),
}));

vi.mock("@vercel/blob", () => blobSdk);

import {
  createVercelPrivateEvidenceStore,
  EvidenceStoreUnavailableError,
} from "@/lib/listening-review/evidence-store.vercel";

const PATHNAME = "listening-review/session-a/upload-a.txt";
const SENSITIVE_URL = "https://private.example/token-secret/upload-a.txt";

function sdkReadResult(bytes = new TextEncoder().encode("safe log\n")) {
  return {
    statusCode: 200 as const,
    stream: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
    headers: new Headers({ authorization: "Bearer provider-secret" }),
    blob: {
      url: SENSITIVE_URL,
      downloadUrl: `${SENSITIVE_URL}?download=1`,
      pathname: PATHNAME,
      contentDisposition: "inline",
      cacheControl: "private",
      uploadedAt: new Date("2026-08-22T00:00:00.000Z"),
      etag: "provider-etag-secret",
      contentType: "text/plain",
      size: bytes.byteLength,
    },
  };
}

describe("Vercel private Listening evidence store", () => {
  beforeEach(() => {
    blobSdk.get.mockReset();
    blobSdk.del.mockReset();
  });

  it("reads the exact server pathname privately without cache and projects only stream metadata", async () => {
    blobSdk.get.mockResolvedValue(sdkReadResult());
    const store = createVercelPrivateEvidenceStore();

    const result = await store.read({ pathname: PATHNAME, useCache: false });

    expect(blobSdk.get).toHaveBeenCalledWith(PATHNAME, {
      access: "private",
      useCache: false,
    });
    expect(result && Object.keys(result).sort()).toEqual(["contentType", "size", "stream"]);
    expect(result).toMatchObject({ contentType: "text/plain", size: 9 });
    expect(JSON.stringify(result)).not.toContain("private.example");
    expect(JSON.stringify(result)).not.toContain("provider-secret");
    expect(result).not.toHaveProperty("pathname");
    expect(result).not.toHaveProperty("url");
  });

  it("returns null for a missing private object", async () => {
    blobSdk.get.mockResolvedValue(null);
    const store = createVercelPrivateEvidenceStore();

    await expect(store.read({ pathname: PATHNAME, useCache: false })).resolves.toBeNull();
  });

  it("fails closed when provider metadata names a different object", async () => {
    blobSdk.get.mockResolvedValue({
      ...sdkReadResult(),
      blob: { ...sdkReadResult().blob, pathname: "listening-review/session-a/other.txt" },
    });
    const store = createVercelPrivateEvidenceStore();

    await expect(store.read({ pathname: PATHNAME, useCache: false }))
      .rejects.toBeInstanceOf(EvidenceStoreUnavailableError);
  });

  it("wraps provider failures and logs only a bounded action and error class", async () => {
    const providerError = new Error(`token=provider-secret url=${SENSITIVE_URL} pathname=${PATHNAME}`);
    blobSdk.get.mockRejectedValue(providerError);
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const store = createVercelPrivateEvidenceStore();

    const failure = store.read({ pathname: PATHNAME, useCache: false });

    await expect(failure).rejects.toMatchObject({
      name: "EvidenceStoreUnavailableError",
      message: "Kho bằng chứng tạm thời không khả dụng.",
    });
    expect(log).toHaveBeenCalledWith({ action: "read", errorClass: "BLOB_SDK_ERROR" });
    expect(JSON.stringify(log.mock.calls)).not.toContain("provider-secret");
    expect(JSON.stringify(log.mock.calls)).not.toContain("private.example");
    expect(JSON.stringify(log.mock.calls)).not.toContain(PATHNAME);
    log.mockRestore();
  });

  it("deletes only a validated server-owned pathname", async () => {
    blobSdk.del.mockResolvedValue(undefined);
    const store = createVercelPrivateEvidenceStore();

    await store.delete(PATHNAME);
    await expect(store.delete("https://private.example/token-secret/file.txt")).rejects.toThrow();
    await expect(store.delete("listening-review/session-a/../file.txt")).rejects.toThrow();

    expect(blobSdk.del).toHaveBeenCalledTimes(1);
    expect(blobSdk.del).toHaveBeenCalledWith(PATHNAME);
  });

  it("sanitizes delete failures without exposing the provider pathname", async () => {
    blobSdk.del.mockRejectedValue(new Error(`delete failed for ${SENSITIVE_URL} ${PATHNAME}`));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const store = createVercelPrivateEvidenceStore();

    await expect(store.delete(PATHNAME)).rejects.toBeInstanceOf(EvidenceStoreUnavailableError);
    expect(log).toHaveBeenCalledWith({ action: "delete", errorClass: "BLOB_SDK_ERROR" });
    expect(JSON.stringify(log.mock.calls)).not.toContain(PATHNAME);
    expect(JSON.stringify(log.mock.calls)).not.toContain("private.example");
    log.mockRestore();
  });
});
