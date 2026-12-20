import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { createSyntheticContestWorkbook } from "@/lib/import/test-fixtures/synthetic-contest-workbook";
import { parseExcelContest } from "@/lib/import/excel-contest-parser";
import { validateXlsxArchive } from "@/lib/import/xlsx-archive";
import { validateXlsxWorkbookXml } from "@/lib/import/xlsx-workbook-xml";
import { validateJsonImport } from "@/lib/import/json-importer";
import { normalizeCsvText, normalizeJsonText } from "@/lib/import/normalize-file";
import { parseImportFiles, readTextImportRequest } from "@/lib/import/request-input";
import {
  MAX_IMPORT_CSV_COLUMNS, MAX_IMPORT_CSV_ROWS, MAX_IMPORT_JSON_DEPTH, MAX_IMPORT_JSON_ITEMS,
  MAX_IMPORT_STRING_LENGTH, MAX_TEXT_IMPORT_FILES, MAX_TEXT_IMPORT_REQUEST_BYTES, MAX_XLSX_ENTRIES,
  MAX_XLSX_ENTRY_BYTES,
} from "@/lib/import/resource-limits";

const database = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: { sourceCollection: { findMany: database.query }, topic: { findMany: database.query }, problem: { findMany: database.query } },
}));

function errors(result: Awaited<ReturnType<typeof parseExcelContest>>) {
  return result.errors.map(({ message }) => message).join(" ");
}

describe("resource-bounded XLSX workbook processing", () => {
  it("reads a generated valid workbook with the existing semantic fields", async () => {
    const result = await parseExcelContest(await createSyntheticContestWorkbook("valid"));
    expect(result.errors).toEqual([]);
    expect(result.data?.questions).toHaveLength(1);
  });

  it("accepts the shipped Excel template archive", async () => {
    const template = await readFile("public/templates/englishphile_contest_import_template.xlsx");
    await expect(validateXlsxArchive(Uint8Array.from(template).buffer)).resolves.toBeUndefined();
  });

  it("bounds worksheet references and range expansion before building workbook objects", () => {
    const budget = { remaining: 6 };
    validateXlsxWorkbookXml(
      '<worksheet><sheetData><row r="2"><c r="B2"/></row></sheetData><mergeCells><mergeCell ref="A1:B2"/></mergeCells></worksheet>',
      "worksheet", budget,
    );
    expect(budget.remaining).toBe(1);
    expect(() => validateXlsxWorkbookXml(
      '<worksheet><dataValidations><dataValidation sqref="A1 A2"/></dataValidations></worksheet>',
      "worksheet", budget,
    )).toThrow("Invalid XLSX worksheet dimensions");
    expect(() => validateXlsxWorkbookXml(
      '<x:worksheet xmlns:x="urn:test"><x:cols><x:col min="1" max="65"/></x:cols></x:worksheet>', "worksheet", { remaining: 100 },
    )).toThrow("Invalid XLSX worksheet dimensions");
  });

  it("charges defined names to the same worksheet allocation budget", () => {
    const xml = "<workbook><definedNames><definedName name=\"Practice\">'Part, one'!$A$1:$B$2</definedName></definedNames></workbook>";
    const budget = { remaining: 5 };
    validateXlsxWorkbookXml(xml, "workbook", budget);
    expect(budget.remaining).toBe(1);
    expect(() => validateXlsxWorkbookXml(xml, "workbook", budget)).toThrow("Invalid XLSX worksheet dimensions");
  });

  it("caps actual decompressed bytes when a small fixture understates its size", async () => {
    const archive = await createSyntheticContestWorkbook("valid");
    const data = new DataView(archive);
    const end = archive.byteLength - 22;
    let directory = data.getUint32(end + 16, true);
    while (data.getUint16(directory + 10, true) !== 8 || data.getUint32(directory + 24, true) <= 1) {
      directory += 46 + data.getUint16(directory + 28, true) +
        data.getUint16(directory + 30, true) + data.getUint16(directory + 32, true);
      expect(directory).toBeLessThan(end);
    }
    const local = data.getUint32(directory + 42, true);
    const actual = data.getUint32(directory + 24, true);
    data.setUint32(directory + 24, actual - 1, true);
    data.setUint32(local + 22, actual - 1, true);
    expect(errors(await parseExcelContest(archive))).toContain("giới hạn giải nén");
  });

  it.each(["entry count", "entry size", "inconsistent header"] as const)(
    "rejects a workbook with invalid %s before ExcelJS receives it",
    async (variant) => {
      const archive = await createSyntheticContestWorkbook("valid");
      const data = new DataView(archive);
      if (variant === "entry count") {
        const end = archive.byteLength - 22;
        data.setUint16(end + 8, MAX_XLSX_ENTRIES + 1, true);
        data.setUint16(end + 10, MAX_XLSX_ENTRIES + 1, true);
      } else if (variant === "entry size") {
        const directory = data.getUint32(archive.byteLength - 22 + 16, true);
        data.setUint32(directory + 24, MAX_XLSX_ENTRY_BYTES + 1, true);
      } else {
        data.setUint16(8, 99, true);
      }
      const load = vi.spyOn(new ExcelJS.Workbook().xlsx.constructor.prototype, "load");
      try {
        const result = await parseExcelContest(archive);
        expect(result.data).toBeNull();
        expect(errors(result)).toContain("giới hạn giải nén");
        expect(load).not.toHaveBeenCalled();
      } finally {
        load.mockRestore();
      }
    },
  );
});

describe("JSON and CSV import limits", () => {
  it("rejects a streamed request over the limit even with a small Content-Length", async () => {
    let canceled = false;
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(MAX_TEXT_IMPORT_REQUEST_BYTES));
        controller.enqueue(new Uint8Array(1));
      },
      cancel() { canceled = true; },
    });
    const request = new Request("http://test.invalid", {
      method: "POST", headers: { "content-length": "1" }, body, duplex: "half",
    } as RequestInit & { duplex: "half" });
    expect(await readTextImportRequest(request)).toMatchObject({ ok: false, status: 413 });
    expect(canceled).toBe(true);
  });

  it("rejects malformed input without database-backed duplicate detection", async () => {
    expect(await validateJsonImport("{")).toMatchObject({ ok: false });
    expect(database.query).not.toHaveBeenCalled();
  });

  it("checks file count, filename and byte length before file normalization", () => {
    expect(() => parseImportFiles(Array.from({ length: MAX_TEXT_IMPORT_FILES + 1 }, () => ({})))).toThrow();
    expect(parseImportFiles([{ fileName: "../example.json", content: "{}" }])).toBeNull();
    expect(parseImportFiles([{ fileName: "valid.json", content: "{}" }])).toEqual([{ fileName: "valid.json", content: "{}" }]);
  });

  it.each([
    "[".repeat(MAX_IMPORT_JSON_DEPTH + 1) + "0" + "]".repeat(MAX_IMPORT_JSON_DEPTH + 1),
    "[" + "0,".repeat(MAX_IMPORT_JSON_ITEMS) + "0]",
    JSON.stringify({ long: "x".repeat(MAX_IMPORT_STRING_LENGTH + 1) }),
  ])("rejects JSON outside structural bounds", (text) => {
    expect(normalizeJsonText(text)).toMatchObject({ payload: null, issues: [{ level: "error" }] });
  });

  it.each([
    "header\n" + "row\n".repeat(MAX_IMPORT_CSV_ROWS),
    ",".repeat(MAX_IMPORT_CSV_COLUMNS),
    "header\n" + "v".repeat(MAX_IMPORT_STRING_LENGTH + 1),
    'header\n"unclosed',
  ])("rejects malformed or oversized CSV", (text) => {
    expect(normalizeCsvText(text)).toMatchObject({ payload: { problems: [] }, issues: [{ level: "error" }] });
  });
});
