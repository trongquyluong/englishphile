import { describe, expect, it } from "vitest";

import { createEvidencePathname } from "@/lib/listening-review/evidence-policy";
import {
  createFakePrivateEvidenceStore,
  type PrivateEvidenceStore,
} from "@/lib/listening-review/evidence-store";

async function readAll(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function screenshotEntry() {
  return {
    pathname: createEvidencePathname({ sessionId: "session-1", uploadId: "upload-1", kind: "SCREENSHOT" }),
    contentType: "image/png" as const,
    bytes: Uint8Array.of(1, 2, 3, 4),
  };
}

describe("fake private Listening evidence store", () => {
  it("stores cloned bytes in memory and exposes only the private read/delete contract", async () => {
    const entry = screenshotEntry();
    const originalBytes = entry.bytes.slice();
    const store: PrivateEvidenceStore = createFakePrivateEvidenceStore([entry]);

    entry.bytes.fill(9);
    entry.pathname = "listening-review/session-1/changed.png";

    expect(Object.keys(store).sort()).toEqual(["delete", "read"]);
    const stored = await store.read({
      pathname: "listening-review/session-1/upload-1.png",
      useCache: false,
    });
    expect(stored).not.toBeNull();
    expect(stored && Object.keys(stored).sort()).toEqual(["contentType", "size", "stream"]);
    expect(stored).not.toHaveProperty("url");
    expect(stored).not.toHaveProperty("publicUrl");
    expect(stored).not.toHaveProperty("privateUrl");
    expect(stored?.contentType).toBe("image/png");
    expect(stored?.size).toBe(4);
    expect(stored && await readAll(stored.stream)).toEqual(originalBytes);
  });

  it("returns a fresh stream and fresh bytes for every read", async () => {
    const entry = screenshotEntry();
    const store = createFakePrivateEvidenceStore([entry]);
    const first = await store.read({ pathname: entry.pathname, useCache: false });
    const second = await store.read({ pathname: entry.pathname, useCache: false });

    expect(first?.stream).not.toBe(second?.stream);
    const firstBytes = first && await readAll(first.stream);
    if (firstBytes) firstBytes.fill(8);
    const third = await store.read({ pathname: entry.pathname, useCache: false });
    expect(third && await readAll(third.stream)).toEqual(Uint8Array.of(1, 2, 3, 4));
  });

  it("returns null for a missing object and removes only the exact object", async () => {
    const entry = screenshotEntry();
    const other = {
      pathname: createEvidencePathname({ sessionId: "session-1", uploadId: "upload-2", kind: "TEXT_LOG" }),
      contentType: "text/plain" as const,
      bytes: Uint8Array.of(0x61),
    };
    const store = createFakePrivateEvidenceStore([entry, other]);

    expect(await store.read({ pathname: "listening-review/session-1/missing.png", useCache: false })).toBeNull();
    await store.delete(entry.pathname);
    expect(await store.read({ pathname: entry.pathname, useCache: false })).toBeNull();
    expect(await store.read({ pathname: other.pathname, useCache: false })).not.toBeNull();
  });

  it("rejects duplicate initial pathnames instead of overwriting bytes", () => {
    const entry = screenshotEntry();
    expect(() => createFakePrivateEvidenceStore([
      entry,
      { ...entry, bytes: Uint8Array.of(9) },
    ])).toThrow();
  });

  it.each([
    "../listening-review/session-1/upload-1.png",
    "/listening-review/session-1/upload-1.png",
    "listening-review/session-1/../upload-1.png",
    "listening-review/session-1\\upload-1.png",
    "listening-review/session-1/upload-1.png\u0000",
    "listening-review/session one/upload-1.png",
    "listening-review/session-1/upload.1.png",
    "https://store.example/evidence.png",
  ])("rejects an unsafe initial pathname: %s", (pathname) => {
    expect(() => createFakePrivateEvidenceStore([{ ...screenshotEntry(), pathname }])).toThrow();
  });

  it.each([
    ["listening-review/session-1/upload-1.jpg", "image/png"],
    ["listening-review/session-1/upload-1.webp", "image/jpeg"],
    ["listening-review/session-1/upload-1.txt", "application/json"],
    ["listening-review/session-1/upload-1.mp4", "video/webm"],
  ] as const)("rejects pathname extension/content-type disagreement", (pathname, contentType) => {
    expect(() => createFakePrivateEvidenceStore([{
      pathname,
      contentType,
      bytes: Uint8Array.of(1),
    }])).toThrow();
  });

  it("rejects unsafe read and delete pathnames", async () => {
    const store = createFakePrivateEvidenceStore([screenshotEntry()]);
    await expect(store.read({ pathname: "listening-review/session-1/../secret.png", useCache: false })).rejects.toThrow();
    await expect(store.delete("listening-review/session-1\\secret.png")).rejects.toThrow();
  });
});
