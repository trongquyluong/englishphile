import { crc32, inflateRawSync } from "node:zlib";
import { fromBufferPromise, parseExtraFields } from "yauzl";
import { createXlsxCellBudget, validateXlsxWorkbookXml } from "@/lib/import/xlsx-workbook-xml";
import {
  MAX_FILE_SIZE_BYTES, MAX_XLSX_COMPRESSION_RATIO, MAX_XLSX_ENTRIES,
  MAX_XLSX_ENTRY_BYTES, MAX_XLSX_EXPANDED_BYTES, MAX_XLSX_XML_MARKUP, MAX_SHEETS,
} from "@/lib/import/resource-limits";

const END_SIGNATURE = 0x06054b50;
const DESCRIPTOR_SIGNATURE = 0x08074b50;
const END_LENGTH = 22;
const DATA_DESCRIPTOR_FLAG = 1 << 3;
const UTF8_FLAG = 1 << 11;
const DEFLATE_HINT_FLAGS = 0b110;
const DISALLOWED_EXTRA_FIELDS = new Set([0x0001, 0x7075, 0x9901]); // ZIP64, alternate path, AES

function requireZip(condition: unknown): asserts condition {
  if (!condition) throw new Error("Invalid XLSX archive");
}

function validateExtraFields(raw: Buffer) {
  const fields = parseExtraFields(raw);
  requireZip(fields.reduce((size, { data }) => size + 4 + data.length, 0) === raw.length);
  requireZip(!fields.some(({ id }) => DISALLOWED_EXTRA_FIELDS.has(id)));
}

function locateDirectory(bytes: Buffer) {
  const start = Math.max(0, bytes.length - END_LENGTH - 0xffff);
  for (let end = bytes.length - END_LENGTH; end >= start; end--) {
    if (bytes.readUInt32LE(end) !== END_SIGNATURE ||
        end + END_LENGTH + bytes.readUInt16LE(end + 20) !== bytes.length) continue;
    // Use one unambiguous end record for preflight and ExcelJS's ZIP reader.
    requireZip(bytes.readUInt16LE(end + 20) === 0);
    const count = bytes.readUInt16LE(end + 10);
    const size = bytes.readUInt32LE(end + 12);
    const offset = bytes.readUInt32LE(end + 16);
    requireZip(bytes.readUInt16LE(end + 4) === 0 && bytes.readUInt16LE(end + 6) === 0);
    requireZip(count === bytes.readUInt16LE(end + 8) && count > 0 && count <= MAX_XLSX_ENTRIES);
    requireZip(offset > 0 && size >= count * 46 && offset + size === end);
    return { offset, end, count };
  }
  throw new Error("Invalid XLSX directory");
}

/**
 * XLSX uses a small subset of ZIP. Walk the central directory through yauzl,
 * cross-check local headers and data descriptors, then inflate every entry
 * with an output cap before ExcelJS can construct the workbook.
 */
export async function validateXlsxArchive(input: ArrayBuffer) {
  requireZip(input.byteLength >= END_LENGTH && input.byteLength <= MAX_FILE_SIZE_BYTES);
  const bytes = Buffer.from(input);
  const directory = locateDirectory(bytes);
  const zip = await fromBufferPromise(bytes, { lazyEntries: true, autoClose: false, strictFileNames: true });
  try {
    requireZip(zip.entryCount === directory.count);
    const names = new Set<string>();
    const spans: Array<{
      start: number; end: number; dataStart: number; compressed: number; size: number; crc: number; method: number; xml: boolean;
      kind: "worksheet" | "workbook" | null;
    }> = [];
    let directoryBytes = 0;
    let worksheets = 0;
    let total = 0;
    for await (const entry of zip.eachEntry()) {
      const { compressedSize, uncompressedSize, compressionMethod, generalPurposeBitFlag, fileName } = entry;
      directoryBytes += 46 + entry.fileNameLength + entry.extraFieldLength + entry.fileCommentLength;
      requireZip(directory.offset + directoryBytes <= directory.end);
      requireZip(entry.versionNeededToExtract <= 20 && (compressionMethod === 0 || compressionMethod === 8));
      const allowedFlags = DATA_DESCRIPTOR_FLAG | UTF8_FLAG | (compressionMethod === 8 ? DEFLATE_HINT_FLAGS : 0);
      requireZip((generalPurposeBitFlag & ~allowedFlags) === 0);
      validateExtraFields(entry.extraFieldRaw);

      // Restrict package part names to an unambiguous ASCII subset.
      const isDirectory = fileName.endsWith("/");
      const path = fileName.replace(/\/$/, "");
      requireZip(path.length <= 255 && entry.fileNameRaw.equals(Buffer.from(fileName, "ascii")) &&
        path.split("/").every((segment) => /^[a-z0-9_.+\[\]-]+$/i.test(segment) && segment !== "." && segment !== ".." && !segment.endsWith(".")));
      const normalized = path.toLowerCase();
      requireZip(!names.has(normalized));
      names.add(normalized);
      const worksheet = /xl\/worksheets\/sheet\d+[.]xml/.test(fileName);
      if (worksheet) {
        requireZip(/^xl\/worksheets\/sheet\d+[.]xml$/.test(fileName) && ++worksheets <= MAX_SHEETS);
      }

      const fileType = (entry.externalFileAttributes >>> 16) & 0xf000;
      requireZip(fileType === 0 || fileType === (isDirectory ? 0x4000 : 0x8000));
      requireZip(!isDirectory || uncompressedSize === 0);
      requireZip(uncompressedSize <= MAX_XLSX_ENTRY_BYTES &&
        uncompressedSize <= MAX_XLSX_COMPRESSION_RATIO * Math.max(compressedSize, 1));
      total += uncompressedSize;
      requireZip(total <= MAX_XLSX_EXPANDED_BYTES);

      const start = entry.relativeOffsetOfLocalHeader;
      requireZip(start + 30 <= directory.offset);
      const local = await zip.readLocalFileHeaderPromise(entry);
      requireZip(local.versionNeededToExtract === entry.versionNeededToExtract &&
        local.generalPurposeBitFlag === generalPurposeBitFlag && local.compressionMethod === compressionMethod &&
        local.fileName.equals(entry.fileNameRaw));
      validateExtraFields(local.extraField);
      let end = local.fileDataStart + compressedSize;
      requireZip(end <= directory.offset);
      if (generalPurposeBitFlag & DATA_DESCRIPTOR_FLAG) {
        requireZip((local.crc32 === 0 || local.crc32 === entry.crc32) &&
          (local.compressedSize === 0 || local.compressedSize === compressedSize) &&
          (local.uncompressedSize === 0 || local.uncompressedSize === uncompressedSize));
        requireZip(end + 12 <= directory.offset);
        // Check both legal descriptor lengths, including the rare unsigned
        // descriptor whose CRC bytes equal the optional signature.
        const matches = (at: number) => at + 12 <= directory.offset &&
          bytes.readUInt32LE(at) === entry.crc32 && bytes.readUInt32LE(at + 4) === compressedSize &&
          bytes.readUInt32LE(at + 8) === uncompressedSize;
        if (bytes.readUInt32LE(end) === DESCRIPTOR_SIGNATURE && matches(end + 4)) end += 16;
        else {
          requireZip(matches(end));
          end += 12;
        }
      } else {
        requireZip(local.crc32 === entry.crc32 && local.compressedSize === compressedSize &&
          local.uncompressedSize === uncompressedSize);
      }
      spans.push({ start, end, dataStart: local.fileDataStart, compressed: compressedSize,
        size: uncompressedSize, crc: entry.crc32, method: compressionMethod,
        xml: normalized.endsWith(".xml") || normalized.endsWith(".rels"),
        kind: worksheet ? "worksheet" : fileName === "xl/workbook.xml" ? "workbook" : null });
    }

    requireZip(directory.offset + directoryBytes === directory.end);
    requireZip(names.has("[content_types].xml") && names.has("xl/workbook.xml"));
    let offset = 0;
    for (const span of spans.sort((a, b) => a.start - b.start)) {
      requireZip(span.start === offset);
      offset = span.end;
    }
    requireZip(offset === directory.offset);

    let xmlMarkupRemaining = MAX_XLSX_XML_MARKUP;
    const cellBudget = createXlsxCellBudget();
    for (const span of spans) {
      const data = bytes.subarray(span.dataStart, span.dataStart + span.compressed);
      let content: Buffer = data;
      if (span.method === 8) {
        const inflated = inflateRawSync(data, { maxOutputLength: Math.max(1, span.size), info: true }) as unknown as {
          buffer: Buffer;
          engine: { bytesWritten: number };
        };
        requireZip(inflated.engine.bytesWritten === data.length);
        content = inflated.buffer;
      }
      requireZip(content.length === span.size && crc32(content) === span.crc);

      if (span.xml) {
        // Bound parser work for very dense XML independently of its byte size.
        // OOXML parts use UTF-8 and do not require a document type declaration.
        const xml = new TextDecoder("utf-8", { fatal: true }).decode(content);
        requireZip(!/<!DOCTYPE|<!ENTITY|\0/i.test(xml));
        for (let index = xml.indexOf("<"); index !== -1; index = xml.indexOf("<", index + 1)) {
          requireZip(--xmlMarkupRemaining >= 0);
        }
        if (span.kind) validateXlsxWorkbookXml(xml, span.kind, cellBudget);
      }
    }
  } finally {
    zip.close();
  }
}
