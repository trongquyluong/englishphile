import { createHash } from "node:crypto";
import { createRequire } from "node:module";

import type sharpFactory from "../../../node_modules/sharp/lib/index";

import type {
  EvidenceExtension,
  EvidenceKind,
  EvidenceMimeType,
  VerifiedEvidenceMetadata,
} from "@/lib/listening-review/types";

const MEBIBYTE = 1024 * 1024;
const CONTAINER_HEADER_LIMIT = 64 * 1024;
const ACTIVE_MARKUP_SCAN_LENGTH = 4096;
const OPAQUE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const EVIDENCE_PATHNAME_PATTERN = /^listening-review\/([A-Za-z0-9][A-Za-z0-9_-]{0,127})\/([A-Za-z0-9][A-Za-z0-9_-]{0,127})\.(png|jpg|webp|txt|json|mp4|webm)$/;
const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
type SharpFactory = typeof sharpFactory;

function isSharpFactory(value: unknown): value is SharpFactory {
  return typeof value === "function";
}

const loadNodeModule: (id: string) => unknown = createRequire(import.meta.url);
const loadedSharp = loadNodeModule("sharp");
if (!isSharpFactory(loadedSharp)) throw new Error("Sharp không khả dụng.");
const sharp = loadedSharp;

export const EVIDENCE_LIMIT_BYTES = Object.freeze({
  SCREENSHOT: 10 * MEBIBYTE,
  TEXT_LOG: 5 * MEBIBYTE,
  STRUCTURED_LOG: 5 * MEBIBYTE,
  SCREEN_RECORDING: 100 * MEBIBYTE,
} satisfies Readonly<Record<EvidenceKind, number>>);

type MimePolicy = {
  kind: EvidenceKind;
  extension: EvidenceExtension;
};

const MIME_POLICIES: Readonly<Record<EvidenceMimeType, MimePolicy>> = Object.freeze({
  "image/png": { kind: "SCREENSHOT", extension: "png" },
  "image/jpeg": { kind: "SCREENSHOT", extension: "jpg" },
  "image/webp": { kind: "SCREENSHOT", extension: "webp" },
  "text/plain": { kind: "TEXT_LOG", extension: "txt" },
  "application/json": { kind: "STRUCTURED_LOG", extension: "json" },
  "video/mp4": { kind: "SCREEN_RECORDING", extension: "mp4" },
  "video/webm": { kind: "SCREEN_RECORDING", extension: "webm" },
});

const DEFAULT_EXTENSION_BY_KIND: Readonly<Record<EvidenceKind, EvidenceExtension>> = Object.freeze({
  SCREENSHOT: "png",
  TEXT_LOG: "txt",
  STRUCTURED_LOG: "json",
  SCREEN_RECORDING: "mp4",
});

export class EvidencePolicyError extends Error {
  constructor() {
    super("Bằng chứng duyệt không hợp lệ.");
    this.name = "EvidencePolicyError";
  }
}

function rejectEvidence(): never {
  throw new EvidencePolicyError();
}

function mimePolicy(value: string): { mimeType: EvidenceMimeType; policy: MimePolicy } {
  if (!Object.prototype.hasOwnProperty.call(MIME_POLICIES, value)) rejectEvidence();
  const mimeType = value as EvidenceMimeType;
  return { mimeType, policy: MIME_POLICIES[mimeType] };
}

function hasBytesAt(bytes: Uint8Array, offset: number, expected: Uint8Array): boolean {
  if (offset < 0 || offset + expected.byteLength > bytes.byteLength) return false;
  return expected.every((byte, index) => bytes[offset + index] === byte);
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (offset < 0 || offset + length > bytes.byteLength) rejectEvidence();
  let value = "";
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index]);
  }
  return value;
}

function readUint32BigEndian(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.byteLength) rejectEvidence();
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0);
}

function readUint32LittleEndian(bytes: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 4 > bytes.byteLength) rejectEvidence();
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0, true);
}

function hasExecutableHeader(bytes: Uint8Array): boolean {
  const signatures = [
    Uint8Array.of(0x4d, 0x5a),
    Uint8Array.of(0x7f, 0x45, 0x4c, 0x46),
    Uint8Array.of(0x23, 0x21),
    Uint8Array.of(0x25, 0x50, 0x44, 0x46, 0x2d),
    Uint8Array.of(0x50, 0x4b, 0x03, 0x04),
    Uint8Array.of(0x00, 0x61, 0x73, 0x6d),
    Uint8Array.of(0xfe, 0xed, 0xfa, 0xce),
    Uint8Array.of(0xfe, 0xed, 0xfa, 0xcf),
    Uint8Array.of(0xce, 0xfa, 0xed, 0xfe),
    Uint8Array.of(0xcf, 0xfa, 0xed, 0xfe),
  ];
  return signatures.some((signature) => hasBytesAt(bytes, 0, signature));
}

function hasLeadingActiveMarkup(value: string): boolean {
  const prefix = value.slice(0, ACTIVE_MARKUP_SCAN_LENGTH);
  let position = 0;
  while (position < prefix.length) {
    while (position < prefix.length && /\s/.test(prefix[position])) position += 1;
    if (!prefix.startsWith("<!--", position)) break;
    const commentEnd = prefix.indexOf("-->", position + 4);
    if (commentEnd < 0) return true;
    position = commentEnd + 3;
  }
  if (position >= prefix.length && value.length > prefix.length) return true;
  const normalized = prefix.slice(position).toLocaleLowerCase("en");
  return /^<(?:!doctype\s+html(?:\s|>)|html(?:\s|>)|body(?:\s|>)|iframe(?:\s|>)|svg(?:\s|>)|script(?:\s|>)|\?xml(?:\s|\?>))/.test(normalized);
}

function hasActiveMarkup(bytes: Uint8Array): boolean {
  const inspectedLength = Math.min(bytes.byteLength, ACTIVE_MARKUP_SCAN_LENGTH);
  let prefix = "";
  for (let index = 0; index < inspectedLength; index += 1) {
    const byte = bytes[index];
    prefix += byte <= 0x7f ? String.fromCharCode(byte) : " ";
  }
  return hasLeadingActiveMarkup(prefix);
}

function containsActiveMarkup(bytes: Uint8Array): boolean {
  let value = "";
  for (const byte of bytes) value += byte <= 0x7f ? String.fromCharCode(byte) : " ";
  const normalized = value.toLocaleLowerCase("en");
  return normalized.includes("<!doctype html")
    || normalized.includes("<html")
    || normalized.includes("<body")
    || normalized.includes("<iframe")
    || normalized.includes("<svg")
    || normalized.includes("<script")
    || normalized.includes("<?xml");
}

function updateCrc32(crc: number, bytes: Uint8Array): number {
  let result = crc;
  for (const byte of bytes) {
    result ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      result = (result >>> 1) ^ ((result & 1) === 1 ? 0xedb88320 : 0);
    }
  }
  return result;
}

function validatePng(bytes: Uint8Array): void {
  if (!hasBytesAt(bytes, 0, PNG_SIGNATURE)) rejectEvidence();
  let position = PNG_SIGNATURE.byteLength;
  let chunkIndex = 0;
  let sawImageData = false;

  while (position < bytes.byteLength) {
    if (position + 12 > bytes.byteLength) rejectEvidence();
    const dataLength = readUint32BigEndian(bytes, position);
    const typeOffset = position + 4;
    const type = asciiAt(bytes, typeOffset, 4);
    if (!/^[A-Za-z]{4}$/.test(type)) rejectEvidence();
    const dataOffset = typeOffset + 4;
    const dataEnd = dataOffset + dataLength;
    const chunkEnd = dataEnd + 4;
    if (!Number.isSafeInteger(chunkEnd) || chunkEnd > bytes.byteLength) rejectEvidence();

    let crc = updateCrc32(0xffffffff, bytes.subarray(typeOffset, typeOffset + 4));
    crc = updateCrc32(crc, bytes.subarray(dataOffset, dataEnd));
    const expectedCrc = (crc ^ 0xffffffff) >>> 0;
    if (readUint32BigEndian(bytes, dataEnd) !== expectedCrc) rejectEvidence();

    if (chunkIndex === 0 && (type !== "IHDR" || dataLength !== 13)) rejectEvidence();
    if (chunkIndex > 0 && type === "IHDR") rejectEvidence();
    if (type === "IDAT") sawImageData = true;
    if (type !== "IDAT" && containsActiveMarkup(bytes.subarray(dataOffset, dataEnd))) rejectEvidence();
    if (type === "IEND") {
      if (dataLength !== 0 || !sawImageData || chunkEnd !== bytes.byteLength) rejectEvidence();
      return;
    }

    position = chunkEnd;
    chunkIndex += 1;
  }
  rejectEvidence();
}

const JPEG_FRAME_MARKERS = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

function validateJpeg(bytes: Uint8Array): void {
  if (!hasBytesAt(bytes, 0, Uint8Array.of(0xff, 0xd8))) rejectEvidence();
  let position = 2;
  let pendingMarker: number | null = null;
  let sawFrame = false;
  let sawScan = false;

  while (position <= bytes.byteLength) {
    let marker: number;
    if (pendingMarker !== null) {
      marker = pendingMarker;
      pendingMarker = null;
    } else {
      if (position >= bytes.byteLength || bytes[position] !== 0xff) rejectEvidence();
      while (position < bytes.byteLength && bytes[position] === 0xff) position += 1;
      if (position >= bytes.byteLength) rejectEvidence();
      marker = bytes[position];
      position += 1;
    }

    if (marker === 0xd9) {
      if (!sawFrame || !sawScan || position !== bytes.byteLength) rejectEvidence();
      return;
    }
    if (marker === 0x00 || marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) rejectEvidence();
    if (position + 2 > bytes.byteLength) rejectEvidence();
    const segmentLength = (bytes[position] << 8) | bytes[position + 1];
    if (segmentLength < 2) rejectEvidence();
    const payloadStart = position + 2;
    const payloadEnd = position + segmentLength;
    if (payloadEnd > bytes.byteLength) rejectEvidence();

    if (JPEG_FRAME_MARKERS.has(marker)) sawFrame = true;
    if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
      const payload = bytes.subarray(payloadStart, payloadEnd);
      if (hasExecutableHeader(payload) || containsActiveMarkup(payload)) rejectEvidence();
    }

    position = payloadEnd;
    if (marker !== 0xda) continue;
    if (!sawFrame) rejectEvidence();
    sawScan = true;

    let foundMarker = false;
    while (position < bytes.byteLength) {
      if (bytes[position] !== 0xff) {
        position += 1;
        continue;
      }
      position += 1;
      while (position < bytes.byteLength && bytes[position] === 0xff) position += 1;
      if (position >= bytes.byteLength) rejectEvidence();
      const scanMarker = bytes[position];
      position += 1;
      if (scanMarker === 0x00 || (scanMarker >= 0xd0 && scanMarker <= 0xd7)) continue;
      pendingMarker = scanMarker;
      foundMarker = true;
      break;
    }
    if (!foundMarker) rejectEvidence();
  }
  rejectEvidence();
}

function validateVp8xPayload(payload: Uint8Array): void {
  if (payload.byteLength !== 10) rejectEvidence();
  if ((payload[0] & 0xc1) !== 0 || payload[1] !== 0 || payload[2] !== 0 || payload[3] !== 0) rejectEvidence();
  const widthMinusOne = payload[4] | (payload[5] << 8) | (payload[6] << 16);
  const heightMinusOne = payload[7] | (payload[8] << 8) | (payload[9] << 16);
  if (widthMinusOne >= 0xffffff || heightMinusOne >= 0xffffff) rejectEvidence();
}

function validateWebp(bytes: Uint8Array): void {
  if (bytes.byteLength < 20 || asciiAt(bytes, 0, 4) !== "RIFF" || asciiAt(bytes, 8, 4) !== "WEBP") rejectEvidence();
  if (readUint32LittleEndian(bytes, 4) !== bytes.byteLength - 8) rejectEvidence();

  const allowedChunks = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP", "EXIF", "XMP "]);
  let position = 12;
  let chunkIndex = 0;
  let sawVp8x = false;
  let sawImageData = false;
  while (position < bytes.byteLength) {
    if (position + 8 > bytes.byteLength) rejectEvidence();
    const type = asciiAt(bytes, position, 4);
    if (!allowedChunks.has(type)) rejectEvidence();
    const dataLength = readUint32LittleEndian(bytes, position + 4);
    const dataStart = position + 8;
    const dataEnd = dataStart + dataLength;
    const chunkEnd = dataEnd + (dataLength % 2);
    if (!Number.isSafeInteger(chunkEnd) || chunkEnd > bytes.byteLength) rejectEvidence();

    if (type === "VP8X") {
      if (chunkIndex !== 0 || sawVp8x) rejectEvidence();
      sawVp8x = true;
      validateVp8xPayload(bytes.subarray(dataStart, dataEnd));
    } else if (chunkIndex === 0 && type !== "VP8 " && type !== "VP8L") {
      rejectEvidence();
    }
    if (type === "VP8 " || type === "VP8L" || type === "ANMF") sawImageData = true;
    if ((type === "EXIF" || type === "XMP ") && containsActiveMarkup(bytes.subarray(dataStart, dataEnd))) rejectEvidence();

    position = chunkEnd;
    chunkIndex += 1;
  }
  if (position !== bytes.byteLength || !sawImageData) rejectEvidence();
}

async function validateImage(bytes: Uint8Array, mimeType: EvidenceMimeType): Promise<void> {
  if (mimeType === "image/png") validatePng(bytes);
  else if (mimeType === "image/jpeg") validateJpeg(bytes);
  else if (mimeType === "image/webp") validateWebp(bytes);
  else rejectEvidence();

  const expectedFormat = mimeType === "image/jpeg" ? "jpeg" : mimeType.slice("image/".length);
  try {
    const image = sharp(Buffer.from(bytes), {
      failOn: "warning",
      limitInputPixels: 40_000_000,
      sequentialRead: true,
    });
    const metadata = await image.metadata();
    if (metadata.format !== expectedFormat || !metadata.width || !metadata.height) rejectEvidence();
    await image.clone().raw().toBuffer();
  } catch {
    rejectEvidence();
  }
}

function validateText(bytes: Uint8Array, mimeType: EvidenceMimeType): void {
  if (bytes.byteLength >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) rejectEvidence();
  if (bytes.includes(0) || hasExecutableHeader(bytes)) rejectEvidence();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    rejectEvidence();
  }
  if (hasLeadingActiveMarkup(text)) rejectEvidence();
  if (mimeType !== "application/json") return;
  try {
    JSON.parse(text);
  } catch {
    rejectEvidence();
  }
}

type Mp4Box = {
  type: string;
  start: number;
  headerLength: number;
  payloadStart: number;
  end: number;
};

function readMp4Box(bytes: Uint8Array, position: number, totalBytes: number): Mp4Box {
  if (position + 8 > bytes.byteLength) rejectEvidence();
  const size32 = readUint32BigEndian(bytes, position);
  const type = asciiAt(bytes, position + 4, 4);
  if (!/^[A-Za-z0-9 ]{4}$/.test(type) || size32 === 0) rejectEvidence();
  let headerLength = 8;
  let size = size32;
  if (size32 === 1) {
    if (position + 16 > bytes.byteLength) rejectEvidence();
    const high = readUint32BigEndian(bytes, position + 8);
    const low = readUint32BigEndian(bytes, position + 12);
    size = high * 2 ** 32 + low;
    headerLength = 16;
  }
  if (!Number.isSafeInteger(size) || size < headerLength) rejectEvidence();
  const end = position + size;
  if (!Number.isSafeInteger(end) || end > totalBytes) rejectEvidence();
  return {
    type,
    start: position,
    headerLength,
    payloadStart: position + headerLength,
    end,
  };
}

function validateMp4(bytes: Uint8Array, totalBytes: number): void {
  const first = readMp4Box(bytes, 0, totalBytes);
  const ftypPayloadLength = first.end - first.payloadStart;
  if (first.type !== "ftyp"
    || first.start !== 0
    || first.end > 1024
    || first.end > bytes.byteLength
    || ftypPayloadLength < 8
    || (ftypPayloadLength - 8) % 4 !== 0) {
    rejectEvidence();
  }
  const knownBrands = new Set(["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "dash", "M4V ", "qt  ", "MSNV"]);
  let knownBrand = knownBrands.has(asciiAt(bytes, first.payloadStart, 4));
  readUint32BigEndian(bytes, first.payloadStart + 4);
  for (let offset = first.payloadStart + 8; offset + 4 <= first.end; offset += 4) {
    if (knownBrands.has(asciiAt(bytes, offset, 4))) knownBrand = true;
  }
  if (!knownBrand) rejectEvidence();

  const allowedBoxes = new Set(["free", "skip", "wide", "mdat", "moov", "moof", "sidx", "styp"]);
  let position = first.end;
  let sawMediaData = false;
  while (position < totalBytes) {
    const box = readMp4Box(bytes, position, totalBytes);
    if (!allowedBoxes.has(box.type)) rejectEvidence();
    if (box.type === "mdat") sawMediaData = true;
    if (box.end > bytes.byteLength) {
      if (box.type !== "mdat" || box.end !== totalBytes || !sawMediaData) rejectEvidence();
      return;
    }
    position = box.end;
  }
  if (position !== totalBytes || !sawMediaData) rejectEvidence();
}

type EbmlVint = {
  length: number;
  value: number;
  unknown: boolean;
};

function readEbmlVint(bytes: Uint8Array, position: number, maxLength: number, preserveMarker: boolean): EbmlVint {
  if (position >= bytes.byteLength) rejectEvidence();
  const first = bytes[position];
  if (first === 0) rejectEvidence();
  let length = 1;
  let marker = 0x80;
  while ((first & marker) === 0) {
    length += 1;
    marker >>>= 1;
  }
  if (length > maxLength || position + length > bytes.byteLength) rejectEvidence();

  let value = preserveMarker ? first : first & (marker - 1);
  let unknown = !preserveMarker && (first & (marker - 1)) === marker - 1;
  for (let index = 1; index < length; index += 1) {
    value = value * 256 + bytes[position + index];
    if (!preserveMarker && bytes[position + index] !== 0xff) unknown = false;
  }
  if (!Number.isSafeInteger(value)) rejectEvidence();
  return { length, value, unknown };
}

function readEbmlUnsigned(bytes: Uint8Array): number {
  if (bytes.byteLength < 1 || bytes.byteLength > 8) rejectEvidence();
  let value = 0;
  for (const byte of bytes) {
    value = value * 256 + byte;
    if (!Number.isSafeInteger(value)) rejectEvidence();
  }
  return value;
}

function validateEbmlHeader(bytes: Uint8Array): number {
  const id = readEbmlVint(bytes, 0, 4, true);
  if (id.value !== 0x1a45dfa3) rejectEvidence();
  const size = readEbmlVint(bytes, id.length, 8, false);
  if (size.unknown || size.value < 1 || size.value > 4096) rejectEvidence();
  let position = id.length + size.length;
  const end = position + size.value;
  if (end > bytes.byteLength) rejectEvidence();

  const required = new Map<number, number | string>();
  while (position < end) {
    const childId = readEbmlVint(bytes, position, 4, true);
    position += childId.length;
    const childSize = readEbmlVint(bytes, position, 8, false);
    position += childSize.length;
    if (childSize.unknown || position + childSize.value > end) rejectEvidence();
    const payload = bytes.subarray(position, position + childSize.value);
    position += childSize.value;

    if (childId.value === 0xec || childId.value === 0xbf) continue;
    if (required.has(childId.value)) rejectEvidence();
    if (childId.value === 0x4282) {
      required.set(childId.value, asciiAt(payload, 0, payload.byteLength));
    } else if ([0x4286, 0x42f7, 0x42f2, 0x42f3, 0x4287, 0x4285].includes(childId.value)) {
      required.set(childId.value, readEbmlUnsigned(payload));
    } else {
      rejectEvidence();
    }
  }

  if (position !== end
    || required.get(0x4282) !== "webm"
    || required.get(0x4286) !== 1
    || required.get(0x42f7) !== 1
    || required.get(0x42f2) !== 4
    || required.get(0x42f3) !== 8
    || typeof required.get(0x4287) !== "number"
    || typeof required.get(0x4285) !== "number"
    || (required.get(0x4287) as number) < 1
    || (required.get(0x4285) as number) < 1
    || (required.get(0x4285) as number) > 2) {
    rejectEvidence();
  }
  return end;
}

function validateWebm(bytes: Uint8Array, totalBytes: number): void {
  let position = validateEbmlHeader(bytes);
  const segmentId = readEbmlVint(bytes, position, 4, true);
  if (segmentId.value !== 0x18538067) rejectEvidence();
  position += segmentId.length;
  const segmentSize = readEbmlVint(bytes, position, 8, false);
  position += segmentSize.length;
  const segmentEnd = segmentSize.unknown ? totalBytes : position + segmentSize.value;
  if (!Number.isSafeInteger(segmentEnd) || segmentEnd !== totalBytes || position >= segmentEnd) rejectEvidence();

  const allowedSegmentChildren = new Set([0x114d9b74, 0x1549a966, 0x1654ae6b, 0x1f43b675, 0x1c53bb6b, 0x1254c367, 0x1941a469, 0x1043a770]);
  let sawCluster = false;
  while (position < segmentEnd) {
    const childId = readEbmlVint(bytes, position, 4, true);
    position += childId.length;
    const childSize = readEbmlVint(bytes, position, 8, false);
    position += childSize.length;
    if (childId.value === 0xec && childSize.unknown) rejectEvidence();
    if (!allowedSegmentChildren.has(childId.value) && childId.value !== 0xec && childId.value !== 0xbf) rejectEvidence();
    const childEnd = childSize.unknown ? segmentEnd : position + childSize.value;
    if (!Number.isSafeInteger(childEnd) || childEnd > segmentEnd) rejectEvidence();
    if (childId.value === 0x1f43b675) sawCluster = true;
    if (childEnd > bytes.byteLength) {
      if (childId.value !== 0x1f43b675 || childEnd !== segmentEnd || !sawCluster) rejectEvidence();
      return;
    }
    position = childEnd;
  }
  if (position !== segmentEnd || !sawCluster) rejectEvidence();
}

function validateVideo(header: Uint8Array, totalBytes: number, mimeType: EvidenceMimeType): void {
  if (mimeType === "video/mp4") validateMp4(header, totalBytes);
  else if (mimeType === "video/webm") validateWebm(header, totalBytes);
  else rejectEvidence();
}

function combineChunks(chunks: readonly Uint8Array[], byteLength: number): Uint8Array {
  const combined = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (offset !== byteLength) rejectEvidence();
  return combined;
}

async function cancelReader(reader: ReadableStreamDefaultReader<Uint8Array>): Promise<void> {
  try {
    await reader.cancel();
  } catch {
    // The verification result is already fail-closed; cancellation is best effort.
  }
}

function acquireEvidenceReader(stream: ReadableStream<Uint8Array>): ReadableStreamDefaultReader<Uint8Array> {
  try {
    return stream.getReader();
  } catch {
    rejectEvidence();
  }
}

export async function verifyEvidenceStream(input: {
  kind: EvidenceKind;
  declaredMime: string;
  stream: ReadableStream<Uint8Array>;
}): Promise<VerifiedEvidenceMetadata> {
  const { mimeType, policy } = mimePolicy(input.declaredMime);
  if (policy.kind !== input.kind || !Object.prototype.hasOwnProperty.call(EVIDENCE_LIMIT_BYTES, input.kind)) rejectEvidence();
  const limit = EVIDENCE_LIMIT_BYTES[input.kind];
  const retainLimit = input.kind === "SCREEN_RECORDING" ? CONTAINER_HEADER_LIMIT : limit;
  const hash = createHash("sha256");
  const chunks: Uint8Array[] = [];
  const reader = acquireEvidenceReader(input.stream);
  let byteLength = 0;
  let retainedLength = 0;

  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      if (!(result.value instanceof Uint8Array)) rejectEvidence();
      const available = limit + 1 - byteLength;
      const acceptedLength = Math.min(result.value.byteLength, Math.max(available, 0));
      if (acceptedLength > 0) {
        const accepted = result.value.subarray(0, acceptedLength);
        hash.update(accepted);
        byteLength += acceptedLength;
        const retained = accepted.subarray(0, Math.min(accepted.byteLength, retainLimit - retainedLength));
        if (retained.byteLength > 0) {
          const clone = Uint8Array.from(retained);
          chunks.push(clone);
          retainedLength += clone.byteLength;
        }
      }
      if (byteLength > limit || result.value.byteLength > acceptedLength) {
        await cancelReader(reader);
        rejectEvidence();
      }
    }
  } catch (error) {
    await cancelReader(reader);
    if (error instanceof EvidencePolicyError) throw error;
    rejectEvidence();
  }

  if (byteLength < 1) rejectEvidence();
  const retainedBytes = combineChunks(chunks, retainedLength);
  if (hasExecutableHeader(retainedBytes)) rejectEvidence();
  if ((input.kind === "SCREENSHOT" || input.kind === "SCREEN_RECORDING") && hasActiveMarkup(retainedBytes)) rejectEvidence();

  if (input.kind === "SCREENSHOT") await validateImage(retainedBytes, mimeType);
  else if (input.kind === "TEXT_LOG" || input.kind === "STRUCTURED_LOG") validateText(retainedBytes, mimeType);
  else validateVideo(retainedBytes, byteLength, mimeType);

  return {
    kind: input.kind,
    mimeType,
    byteLength,
    sha256: hash.digest("hex"),
    extension: policy.extension,
  };
}

export function createEvidencePathname(input: {
  sessionId: string;
  uploadId: string;
  kind: EvidenceKind;
}): string {
  if (!OPAQUE_ID_PATTERN.test(input.sessionId) || !OPAQUE_ID_PATTERN.test(input.uploadId)) rejectEvidence();
  if (!Object.prototype.hasOwnProperty.call(DEFAULT_EXTENSION_BY_KIND, input.kind)) rejectEvidence();
  return `listening-review/${input.sessionId}/${input.uploadId}.${DEFAULT_EXTENSION_BY_KIND[input.kind]}`;
}

export function assertEvidencePathnameMatchesMime(pathname: string, contentType: string): void {
  const match = EVIDENCE_PATHNAME_PATTERN.exec(pathname);
  if (!match) rejectEvidence();
  const { policy } = mimePolicy(contentType);
  if (match[3] !== policy.extension) rejectEvidence();
}
