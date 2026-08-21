import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  EVIDENCE_LIMIT_BYTES,
  EvidencePolicyError,
  createEvidencePathname,
  verifyEvidenceStream,
} from "@/lib/listening-review/evidence-policy";
import type { EvidenceKind } from "@/lib/listening-review/types";

const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64",
);
const JPEG_BYTES = Buffer.from(
  "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABgj/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABykX//Z",
  "base64",
);
const VP8X_WEBP_BYTES = Buffer.from(
  "UklGRlgAAABXRUJQVlA4WAoAAAAQAAAAAAAAAAAAQUxQSAIAAAAAgFZQOCAwAAAA0AEAnQEqAQABAAFAJiWgAnS6AfgAA7AA/vLrf/zYFc1z7/f/0uD9Lg/S4P/SkAAA",
  "base64",
);
const TEXT_ENCODER = new TextEncoder();

type EvidenceFixture = {
  kind: EvidenceKind;
  mimeType: string;
  extension: string;
  bytes: Uint8Array;
};

function concatenate(...chunks: readonly Uint8Array[]): Uint8Array {
  const byteLength = chunks.reduce((total, chunk) => total + chunk.byteLength, 0);
  const result = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

function uint32BigEndian(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

function uint32LittleEndian(value: number): Uint8Array {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value, true);
  return bytes;
}

function uint64BigEndian(value: number): Uint8Array {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error("64-bit fixture value is out of range.");
  return concatenate(
    uint32BigEndian(Math.floor(value / 2 ** 32)),
    uint32BigEndian(value % 2 ** 32),
  );
}

function ascii(value: string): Uint8Array {
  return Uint8Array.from([...value].map((character) => character.charCodeAt(0)));
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const typeBytes = ascii(type);
  return concatenate(
    uint32BigEndian(data.byteLength),
    typeBytes,
    data,
    uint32BigEndian(crc32(concatenate(typeBytes, data))),
  );
}

function paddedPng(totalBytes: number): Uint8Array {
  const iend = PNG_BYTES.subarray(PNG_BYTES.byteLength - 12);
  const beforeIend = PNG_BYTES.subarray(0, PNG_BYTES.byteLength - 12);
  const paddingLength = totalBytes - beforeIend.byteLength - iend.byteLength - 12;
  if (paddingLength < 0) throw new Error("PNG fixture target is too small.");
  return concatenate(beforeIend, pngChunk("raNd", new Uint8Array(paddingLength)), iend);
}

function mp4Header(totalBytes: number): Uint8Array {
  const ftypPayload = concatenate(ascii("isom"), uint32BigEndian(0), ascii("isom"), ascii("mp42"));
  const ftyp = concatenate(uint32BigEndian(ftypPayload.byteLength + 8), ascii("ftyp"), ftypPayload);
  const mdatSize = totalBytes - ftyp.byteLength;
  if (mdatSize < 8) throw new Error("MP4 fixture target is too small.");
  return concatenate(ftyp, uint32BigEndian(mdatSize), ascii("mdat"));
}

function mp4Ftyp(input: {
  extended: boolean;
  majorBrand: string;
  minorVersion?: number;
  compatibleBrands?: readonly string[];
  includeMinorVersion?: boolean;
}): Uint8Array {
  const payload = concatenate(
    ascii(input.majorBrand),
    input.includeMinorVersion === false ? new Uint8Array() : uint32BigEndian(input.minorVersion ?? 0),
    ...(input.compatibleBrands ?? []).map(ascii),
  );
  const headerLength = input.extended ? 16 : 8;
  const totalSize = headerLength + payload.byteLength;
  return input.extended
    ? concatenate(uint32BigEndian(1), ascii("ftyp"), uint64BigEndian(totalSize), payload)
    : concatenate(uint32BigEndian(totalSize), ascii("ftyp"), payload);
}

function mp4WithFtyp(ftyp: Uint8Array): Uint8Array {
  return concatenate(ftyp, uint32BigEndian(8), ascii("mdat"));
}

function ebmlSize(value: number, length = 1): Uint8Array {
  const max = 2 ** (7 * length) - 2;
  if (!Number.isSafeInteger(value) || value < 0 || value > max) {
    throw new Error("EBML fixture size is out of range.");
  }
  const bytes = new Uint8Array(length);
  let remaining = value;
  for (let index = length - 1; index >= 0; index -= 1) {
    bytes[index] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  bytes[0] |= 1 << (8 - length);
  return bytes;
}

function ebmlElement(id: readonly number[], payload: Uint8Array): Uint8Array {
  return concatenate(Uint8Array.from(id), ebmlSize(payload.byteLength), payload);
}

function ebmlHeader(payloadOverride?: Uint8Array): Uint8Array {
  const payload = payloadOverride ?? concatenate(
    ebmlElement([0x42, 0x86], Uint8Array.of(1)),
    ebmlElement([0x42, 0xf7], Uint8Array.of(1)),
    ebmlElement([0x42, 0xf2], Uint8Array.of(4)),
    ebmlElement([0x42, 0xf3], Uint8Array.of(8)),
    ebmlElement([0x42, 0x82], ascii("webm")),
    ebmlElement([0x42, 0x87], Uint8Array.of(4)),
    ebmlElement([0x42, 0x85], Uint8Array.of(2)),
  );
  return concatenate(Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3), ebmlSize(payload.byteLength), payload);
}

function webmBytes(segmentPayload = ebmlElement([0x1f, 0x43, 0xb6, 0x75], new Uint8Array())): Uint8Array {
  return concatenate(
    ebmlHeader(),
    Uint8Array.of(0x18, 0x53, 0x80, 0x67),
    ebmlSize(segmentPayload.byteLength),
    segmentPayload,
  );
}

function webmHeader(totalBytes: number): Uint8Array {
  const header = ebmlHeader();
  const segmentPayloadLength = totalBytes - header.byteLength - 8;
  const clusterPayloadLength = segmentPayloadLength - 8;
  if (clusterPayloadLength < 0) throw new Error("WebM fixture target is too small.");
  return concatenate(
    header,
    Uint8Array.of(0x18, 0x53, 0x80, 0x67),
    ebmlSize(segmentPayloadLength, 4),
    Uint8Array.of(0x1f, 0x43, 0xb6, 0x75),
    ebmlSize(clusterPayloadLength, 4),
  );
}

function streamFromBytes(bytes: Uint8Array, chunkSize = bytes.byteLength || 1): ReadableStream<Uint8Array> {
  let offset = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= bytes.byteLength) {
        controller.close();
        return;
      }
      const end = Math.min(offset + chunkSize, bytes.byteLength);
      controller.enqueue(bytes.subarray(offset, end));
      offset = end;
    },
  });
}

function zeroPaddedStream(prefix: Uint8Array, totalBytes: number, state?: { pulls: number; cancelled: boolean }): ReadableStream<Uint8Array> {
  let offset = 0;
  const chunkSize = 1024 * 1024;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (state) state.pulls += 1;
      if (offset >= totalBytes) {
        controller.close();
        return;
      }
      if (offset === 0) {
        controller.enqueue(prefix.slice());
        offset = prefix.byteLength;
        return;
      }
      const length = Math.min(chunkSize, totalBytes - offset);
      controller.enqueue(new Uint8Array(length));
      offset += length;
    },
    cancel() {
      if (state) state.cancelled = true;
    },
  });
}

async function rejectEvidence(fixture: Pick<EvidenceFixture, "kind" | "mimeType" | "bytes">): Promise<void> {
  await expect(verifyEvidenceStream({
    kind: fixture.kind,
    declaredMime: fixture.mimeType,
    stream: streamFromBytes(fixture.bytes),
  })).rejects.toThrow();
}

const VALID_FIXTURES: readonly EvidenceFixture[] = [
  { kind: "SCREENSHOT", mimeType: "image/png", extension: "png", bytes: PNG_BYTES },
  { kind: "SCREENSHOT", mimeType: "image/jpeg", extension: "jpg", bytes: JPEG_BYTES },
  { kind: "SCREENSHOT", mimeType: "image/webp", extension: "webp", bytes: VP8X_WEBP_BYTES },
  { kind: "TEXT_LOG", mimeType: "text/plain", extension: "txt", bytes: TEXT_ENCODER.encode("Dòng nhật ký hợp lệ.\n") },
  { kind: "STRUCTURED_LOG", mimeType: "application/json", extension: "json", bytes: TEXT_ENCODER.encode('{"ok":true,"count":1}') },
  { kind: "SCREEN_RECORDING", mimeType: "video/mp4", extension: "mp4", bytes: mp4Header(32) },
  { kind: "SCREEN_RECORDING", mimeType: "video/webm", extension: "webm", bytes: webmBytes() },
];

describe("Listening review evidence byte policy", () => {
  it.each(VALID_FIXTURES)("accepts exact $mimeType content for $kind", async (fixture) => {
    const metadata = await verifyEvidenceStream({
      kind: fixture.kind,
      declaredMime: fixture.mimeType,
      stream: streamFromBytes(fixture.bytes, 7),
    });

    expect(metadata).toEqual({
      kind: fixture.kind,
      mimeType: fixture.mimeType,
      byteLength: fixture.bytes.byteLength,
      sha256: createHash("sha256").update(fixture.bytes).digest("hex"),
      extension: fixture.extension,
    });
  });

  it("accepts a structurally valid extended WebP VP8X image", async () => {
    expect(ascii("VP8X").every((byte, index) => VP8X_WEBP_BYTES[12 + index] === byte)).toBe(true);
    const metadata = await verifyEvidenceStream({
      kind: "SCREENSHOT",
      declaredMime: "image/webp",
      stream: streamFromBytes(VP8X_WEBP_BYTES),
    });
    expect(metadata.mimeType).toBe("image/webp");
  });

  it.each([
    ["SCREENSHOT", "text/plain"],
    ["TEXT_LOG", "image/png"],
    ["STRUCTURED_LOG", "text/plain"],
    ["SCREEN_RECORDING", "image/webp"],
  ] as const)("rejects the declared MIME/evidence kind disagreement for %s", async (kind, declaredMime) => {
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(Uint8Array.of(1));
        controller.close();
      },
    });
    await expect(verifyEvidenceStream({ kind, declaredMime, stream })).rejects.toThrow();
  });

  it.each([
    ["image/png", JPEG_BYTES],
    ["image/jpeg", PNG_BYTES],
    ["image/webp", PNG_BYTES],
    ["video/mp4", webmBytes()],
    ["video/webm", mp4Header(32)],
  ] as const)("rejects bytes whose signature disagrees with %s", async (mimeType, bytes) => {
    await rejectEvidence({
      kind: mimeType.startsWith("image/") ? "SCREENSHOT" : "SCREEN_RECORDING",
      mimeType,
      bytes,
    });
  });

  it.each([
    ["SCREENSHOT", "image/png"],
    ["TEXT_LOG", "text/plain"],
    ["STRUCTURED_LOG", "application/json"],
    ["SCREEN_RECORDING", "video/mp4"],
  ] as const)("rejects zero-byte %s evidence", async (kind, mimeType) => {
    await rejectEvidence({ kind, mimeType, bytes: new Uint8Array() });
  });

  it.each([
    ["text/plain", Uint8Array.of(0xc3, 0x28)],
    ["application/json", Uint8Array.of(0xc3, 0x28)],
    ["text/plain", Uint8Array.of(0xef, 0xbb, 0xbf, 0x61)],
    ["application/json", Uint8Array.of(0xef, 0xbb, 0xbf, 0x7b, 0x7d)],
    ["text/plain", Uint8Array.of(0x61, 0, 0x62)],
    ["application/json", Uint8Array.of(0x7b, 0x22, 0x61, 0x22, 0x3a, 0, 0x31, 0x7d)],
  ] as const)("requires fatal UTF-8 without BOM or NUL for %s", async (mimeType, bytes) => {
    await rejectEvidence({
      kind: mimeType === "text/plain" ? "TEXT_LOG" : "STRUCTURED_LOG",
      mimeType,
      bytes,
    });
  });

  it.each([
    "{",
    '{"ok":true} trailing',
    '{"ok":true,}',
    "undefined",
  ])("rejects malformed or non-JSON structured logs: %s", async (value) => {
    await rejectEvidence({
      kind: "STRUCTURED_LOG",
      mimeType: "application/json",
      bytes: TEXT_ENCODER.encode(value),
    });
  });

  it.each([
    "<!-- bounded comment --><html><body>active</body></html>",
    " \r\n\t<body onload=alert(1)>active</body>",
    "<iframe srcdoc='<script>alert(1)</script>'></iframe>",
    "<svg onload=alert(1)></svg>",
  ])("rejects leading active markup in a plain-text log: %s", async (value) => {
    await rejectEvidence({
      kind: "TEXT_LOG",
      mimeType: "text/plain",
      bytes: TEXT_ENCODER.encode(value),
    });
  });

  it.each([
    ["tag straddles the former prefix boundary", `${" ".repeat(4095)}<html><body>active</body></html>`],
    ["tag begins after the former prefix boundary", `${" ".repeat(4096)}<svg onload=alert(1)></svg>`],
    ["closed comment crosses the former boundary before a tag", `<!--${"x".repeat(4092)}--><iframe></iframe>`],
  ] as const)("rejects active markup when %s", async (_name, value) => {
    await rejectEvidence({
      kind: "TEXT_LOG",
      mimeType: "text/plain",
      bytes: TEXT_ENCODER.encode(value),
    });
  });

  it("fails closed on an unterminated leading HTML comment", async () => {
    await rejectEvidence({
      kind: "TEXT_LOG",
      mimeType: "text/plain",
      bytes: TEXT_ENCODER.encode(` \n<!--${"x".repeat(5000)}`),
    });
  });

  it.each([
    ["long-whitespace prose", `${" ".repeat(4096)}Kết quả vẫn là văn bản: 2 < 3.`],
    ["long closed comment before prose", `<!--${"x".repeat(4092)}--> Nội dung <svg> xuất hiện sau lời dẫn.`],
  ] as const)("accepts safe %s", async (_name, value) => {
    await expect(verifyEvidenceStream({
      kind: "TEXT_LOG",
      declaredMime: "text/plain",
      stream: streamFromBytes(TEXT_ENCODER.encode(value), 257),
    })).resolves.toMatchObject({ mimeType: "text/plain" });
  });

  it("accepts strict JSON after whitespace longer than the former prefix", async () => {
    const value = `${" ".repeat(4096)}{"message":"safe <html> value"}`;
    await expect(verifyEvidenceStream({
      kind: "STRUCTURED_LOG",
      declaredMime: "application/json",
      stream: streamFromBytes(TEXT_ENCODER.encode(value), 257),
    })).resolves.toMatchObject({ mimeType: "application/json" });
  });

  it.each([
    "Kết quả so sánh: 2 < 3 và 5 > 4.",
    "Nhật ký ghi lại chuỗi <body onload> như dữ liệu, không phải tài liệu HTML.",
    "prefix <!-- comment --> <svg onload=alert(1)> remains ordinary logged prose",
  ])("accepts ordinary plain text containing angle brackets: %s", async (value) => {
    await expect(verifyEvidenceStream({
      kind: "TEXT_LOG",
      declaredMime: "text/plain",
      stream: streamFromBytes(TEXT_ENCODER.encode(value), 5),
    })).resolves.toMatchObject({ mimeType: "text/plain" });
  });

  it("accepts active-markup text when it is only a JSON string value", async () => {
    await expect(verifyEvidenceStream({
      kind: "STRUCTURED_LOG",
      declaredMime: "application/json",
      stream: streamFromBytes(TEXT_ENCODER.encode('{"message":"<svg onload=alert(1)>"}')),
    })).resolves.toMatchObject({ mimeType: "application/json" });
  });

  it.each([
    Uint8Array.of(0x4d, 0x5a, 0x90, 0),
    Uint8Array.of(0x7f, 0x45, 0x4c, 0x46),
    TEXT_ENCODER.encode("#!/bin/sh\necho unsafe"),
    TEXT_ENCODER.encode("%PDF-1.7"),
  ])("rejects executable or active-content headers", async (bytes) => {
    await rejectEvidence({ kind: "TEXT_LOG", mimeType: "text/plain", bytes });
  });

  it.each([
    TEXT_ENCODER.encode("<!doctype html><html></html>"),
    TEXT_ENCODER.encode("  <script>alert(1)</script>"),
    concatenate(PNG_BYTES, TEXT_ENCODER.encode("<script>alert(1)</script>")),
    concatenate(JPEG_BYTES, TEXT_ENCODER.encode("<html></html>")),
  ])("rejects HTML disguised as an image or appended after an image", async (bytes) => {
    await rejectEvidence({
      kind: "SCREENSHOT",
      mimeType: bytes[0] === 0xff ? "image/jpeg" : "image/png",
      bytes,
    });
  });

  it("rejects a structurally valid JPEG carrying an HTML comment-segment polyglot", async () => {
    const payload = TEXT_ENCODER.encode("<script>alert(1)</script>");
    const comment = concatenate(Uint8Array.of(0xff, 0xfe), Uint8Array.of(0, payload.byteLength + 2), payload);
    const polyglot = concatenate(JPEG_BYTES.subarray(0, 2), comment, JPEG_BYTES.subarray(2));
    await rejectEvidence({ kind: "SCREENSHOT", mimeType: "image/jpeg", bytes: polyglot });
  });

  it.each([
    concatenate(PNG_BYTES.subarray(0, 8), ascii("not-a-png")),
    concatenate(VP8X_WEBP_BYTES.subarray(0, 4), uint32LittleEndian(1), VP8X_WEBP_BYTES.subarray(8)),
  ])("rejects malformed image containers", async (bytes) => {
    await rejectEvidence({
      kind: "SCREENSHOT",
      mimeType: bytes[0] === 0x52 ? "image/webp" : "image/png",
      bytes,
    });
  });

  it.each([
    mp4Header(32).subarray(0, 24),
    concatenate(uint32BigEndian(7), ascii("ftyp"), ascii("isom")),
    concatenate(mp4Header(32), TEXT_ENCODER.encode("<html></html>")),
  ])("rejects truncated, malformed, and trailing-payload MP4 containers", async (bytes) => {
    await rejectEvidence({ kind: "SCREEN_RECORDING", mimeType: "video/mp4", bytes });
  });

  it.each([
    mp4WithFtyp(mp4Ftyp({
      extended: false,
      majorBrand: "isom",
      compatibleBrands: [],
    })),
    mp4WithFtyp(mp4Ftyp({
      extended: true,
      majorBrand: "zzzz",
      compatibleBrands: ["mp42"],
    })),
  ])("accepts ordinary and extended-size ftyp layouts with complete relative fields", async (bytes) => {
    await expect(verifyEvidenceStream({
      kind: "SCREEN_RECORDING",
      declaredMime: "video/mp4",
      stream: streamFromBytes(bytes, 3),
    })).resolves.toMatchObject({ mimeType: "video/mp4", byteLength: bytes.byteLength });
  });

  it.each([
    ["minor version impersonates a compatible brand", mp4WithFtyp(mp4Ftyp({
      extended: true,
      majorBrand: "zzzz",
      minorVersion: 0x69736f6d,
      compatibleBrands: [],
    }))],
    ["extended ftyp omits mandatory minor version", mp4WithFtyp(mp4Ftyp({
      extended: true,
      majorBrand: "isom",
      includeMinorVersion: false,
    }))],
    ["ordinary ftyp has no known major or compatible brand", mp4WithFtyp(mp4Ftyp({
      extended: false,
      majorBrand: "zzzz",
      compatibleBrands: ["nope"],
    }))],
    ["extended-size field is truncated", concatenate(uint32BigEndian(1), ascii("ftyp"), uint32BigEndian(0))],
  ] as const)("rejects invalid ftyp layout: %s", async (_name, bytes) => {
    await rejectEvidence({ kind: "SCREEN_RECORDING", mimeType: "video/mp4", bytes });
  });

  it.each([
    concatenate(Uint8Array.of(0x1a, 0x45, 0xdf, 0xa3, 0x84), ascii("webm")),
    webmBytes(Uint8Array.of(0xec, 0x8a, 0)),
    webmBytes(concatenate(Uint8Array.of(0xec, 0xff), ascii("webm"))),
    webmBytes(concatenate(Uint8Array.of(0x18, 0x53, 0x80, 0x67), ebmlSize(0))),
  ])("rejects WebM magic-word spoofs and malformed Void/container structures", async (bytes) => {
    await rejectEvidence({ kind: "SCREEN_RECORDING", mimeType: "video/webm", bytes });
  });

  it("returns the independently known SHA-256 across stream chunks", async () => {
    const bytes = TEXT_ENCODER.encode("hello\n");
    const metadata = await verifyEvidenceStream({
      kind: "TEXT_LOG",
      declaredMime: "text/plain",
      stream: streamFromBytes(bytes, 2),
    });
    expect(metadata.sha256).toBe("5891b5b522d5df086d0ff0b110fbd9d21bb4fc7163af34d08286a2e846f6be03");
  });

  it("does not mutate caller-owned byte chunks", async () => {
    const bytes = TEXT_ENCODER.encode("immutable caller bytes\n");
    const before = bytes.slice();
    await verifyEvidenceStream({
      kind: "TEXT_LOG",
      declaredMime: "text/plain",
      stream: streamFromBytes(bytes, 3),
    });
    expect(bytes).toEqual(before);
  });

  it("normalizes native locked-stream reader acquisition failure", async () => {
    const stream = streamFromBytes(TEXT_ENCODER.encode("locked stream\n"));
    const heldReader = stream.getReader();
    try {
      const error = await verifyEvidenceStream({
        kind: "TEXT_LOG",
        declaredMime: "text/plain",
        stream,
      }).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(EvidencePolicyError);
      expect(error).toMatchObject({
        name: "EvidencePolicyError",
        message: "Bằng chứng duyệt không hợp lệ.",
      });
      expect(String(error)).not.toMatch(/locked|invalid state/i);
    } finally {
      await heldReader.cancel();
      heldReader.releaseLock();
    }
  });

  it("normalizes a hostile getReader failure without touching unrelated properties", async () => {
    let unrelatedPropertyRead = false;
    const hostileStream = {
      getReader(): ReadableStreamDefaultReader<Uint8Array> {
        throw new Error("RAW_GET_READER_SENTINEL");
      },
    };
    Object.defineProperty(hostileStream, "locked", {
      get() {
        unrelatedPropertyRead = true;
        throw new Error("UNRELATED_PROPERTY_SENTINEL");
      },
    });

    const error = await verifyEvidenceStream({
      kind: "TEXT_LOG",
      declaredMime: "text/plain",
      stream: hostileStream as ReadableStream<Uint8Array>,
    }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(EvidencePolicyError);
    expect(error).toMatchObject({
      name: "EvidencePolicyError",
      message: "Bằng chứng duyệt không hợp lệ.",
    });
    expect(String(error)).not.toContain("RAW_GET_READER_SENTINEL");
    expect(unrelatedPropertyRead).toBe(false);
  });

  it("accepts each exact kind limit", async () => {
    const screenshot = paddedPng(EVIDENCE_LIMIT_BYTES.SCREENSHOT);
    await expect(verifyEvidenceStream({
      kind: "SCREENSHOT",
      declaredMime: "image/png",
      stream: streamFromBytes(screenshot, 1024 * 1024),
    })).resolves.toMatchObject({ byteLength: EVIDENCE_LIMIT_BYTES.SCREENSHOT });

    const text = new Uint8Array(EVIDENCE_LIMIT_BYTES.TEXT_LOG).fill(0x61);
    await expect(verifyEvidenceStream({
      kind: "TEXT_LOG",
      declaredMime: "text/plain",
      stream: streamFromBytes(text, 1024 * 1024),
    })).resolves.toMatchObject({ byteLength: EVIDENCE_LIMIT_BYTES.TEXT_LOG });

    const json = TEXT_ENCODER.encode(`"${"a".repeat(EVIDENCE_LIMIT_BYTES.STRUCTURED_LOG - 2)}"`);
    await expect(verifyEvidenceStream({
      kind: "STRUCTURED_LOG",
      declaredMime: "application/json",
      stream: streamFromBytes(json, 1024 * 1024),
    })).resolves.toMatchObject({ byteLength: EVIDENCE_LIMIT_BYTES.STRUCTURED_LOG });

    const videoBytes = EVIDENCE_LIMIT_BYTES.SCREEN_RECORDING;
    await expect(verifyEvidenceStream({
      kind: "SCREEN_RECORDING",
      declaredMime: "video/mp4",
      stream: zeroPaddedStream(mp4Header(videoBytes), videoBytes),
    })).resolves.toMatchObject({ byteLength: videoBytes });
  }, 30_000);

  it.each([
    ["SCREENSHOT", "image/png"],
    ["TEXT_LOG", "text/plain"],
    ["STRUCTURED_LOG", "application/json"],
    ["SCREEN_RECORDING", "video/webm"],
  ] as const)("rejects %s at its limit plus one without reading beyond the overflow byte", async (kind, declaredMime) => {
    const limit = EVIDENCE_LIMIT_BYTES[kind];
    const totalBytes = limit + 1;
    const prefix = kind === "SCREENSHOT"
      ? paddedPng(limit)
      : kind === "SCREEN_RECORDING"
        ? webmHeader(totalBytes)
        : kind === "STRUCTURED_LOG"
          ? TEXT_ENCODER.encode("[")
          : TEXT_ENCODER.encode("log\n");
    const state = { pulls: 0, cancelled: false };

    await expect(verifyEvidenceStream({
      kind,
      declaredMime,
      stream: zeroPaddedStream(prefix, totalBytes, state),
    })).rejects.toThrow();

    expect(state.cancelled).toBe(true);
    expect(state.pulls).toBeLessThanOrEqual(Math.ceil((limit - prefix.byteLength + 1) / (1024 * 1024)) + 1);
  }, 30_000);
});

describe("Listening review evidence pathname policy", () => {
  it.each([
    ["SCREENSHOT", "png"],
    ["TEXT_LOG", "txt"],
    ["STRUCTURED_LOG", "json"],
    ["SCREEN_RECORDING", "mp4"],
  ] as const)("creates an opaque server pathname for %s", (kind, extension) => {
    expect(createEvidencePathname({
      sessionId: "018f4f99-7b6c-7db4-a72f-6c3010c46aa1",
      uploadId: "018f4f99-7b6c-7db4-a72f-6c3010c46aa2",
      kind,
    })).toBe(`listening-review/018f4f99-7b6c-7db4-a72f-6c3010c46aa1/018f4f99-7b6c-7db4-a72f-6c3010c46aa2.${extension}`);
  });

  it.each([
    ["../session", "upload"],
    ["session/child", "upload"],
    ["session\\child", "upload"],
    ["session\u0000", "upload"],
    [" session", "upload"],
    ["session", "../upload"],
    ["session", "upload.png"],
    ["session", "upload/child"],
    ["session", "upload\\child"],
    ["session", "upload\u001f"],
    ["session", ""],
  ])("rejects non-opaque or unsafe IDs %#", (sessionId, uploadId) => {
    expect(() => createEvidencePathname({ sessionId, uploadId, kind: "SCREENSHOT" })).toThrow();
  });

  it("does not accept client filename or URL material", () => {
    const pathname = createEvidencePathname({ sessionId: "session-1", uploadId: "upload-1", kind: "TEXT_LOG" });
    expect(pathname).toBe("listening-review/session-1/upload-1.txt");
    expect(pathname).not.toMatch(/report|https?:|private|blob/i);
  });
});
