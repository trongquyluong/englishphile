import { SaxesParser } from "saxes";
import { MAX_ROWS_PER_SHEET, MAX_TOTAL_CELLS } from "@/lib/import/resource-limits";

const MAX_WORKSHEET_COLUMNS = 64;
const MAX_XML_DEPTH = 64;
// ExcelJS checks each merge against prior merges in the worksheet.
const MAX_MERGED_RANGES_PER_SHEET = 256;

export type XlsxCellBudget = { remaining: number };

function outsideWorkbookLimits(): never {
  throw new Error("Invalid XLSX worksheet dimensions");
}

function boundedPosition(raw: string | undefined, upper: number) {
  if (!raw || !/^\d{1,5}$/.test(raw)) return outsideWorkbookLimits();
  const value = Number(raw);
  if (value < 1 || value > upper) return outsideWorkbookLimits();
  return value;
}

function cellPosition(reference: string | undefined) {
  const cell = /^\$?([A-Z]{1,3})\$?(\d{1,5})$/i.exec(reference ?? "");
  if (!cell) return outsideWorkbookLimits();
  const row = boundedPosition(cell[2], MAX_ROWS_PER_SHEET);
  let column = 0;
  for (const letter of cell[1].toUpperCase()) column = column * 26 + letter.charCodeAt(0) - 64;
  if (column > MAX_WORKSHEET_COLUMNS) return outsideWorkbookLimits();
  return { row, column };
}

function reserveCells(budget: XlsxCellBudget, count: number) {
  budget.remaining -= count;
  if (budget.remaining < 0) outsideWorkbookLimits();
}

function reserveRange(budget: XlsxCellBudget, range: string) {
  const [start, end, extra] = range.split(":");
  if (extra !== undefined) return outsideWorkbookLimits();
  const first = cellPosition(start);
  const last = end === undefined ? first : cellPosition(end);
  if (last.row < first.row || last.column < first.column) return outsideWorkbookLimits();
  reserveCells(budget, (last.row - first.row + 1) * (last.column - first.column + 1));
}

function reserveDefinedName(budget: XlsxCellBudget, formula: string) {
  // Sheet names can contain commas between quotes. Excel escapes an apostrophe
  // by doubling it, which leaves the quote state unchanged.
  let quoted = false;
  let start = 0;
  for (let index = 0; index <= formula.length; index++) {
    if (formula[index] === "'") quoted = !quoted;
    if ((formula[index] === "," && !quoted) || index === formula.length) {
      const item = formula.slice(start, index).trim();
      const qualifier = item.lastIndexOf("!");
      if (qualifier < 1) return outsideWorkbookLimits();
      reserveRange(budget, item.slice(qualifier + 1));
      start = index + 1;
    }
  }
  if (quoted) outsideWorkbookLimits();
}

/** Check references that ExcelJS turns into cells or column and row objects. */
export function validateXlsxWorkbookXml(xml: string, kind: "worksheet" | "workbook", budget: XlsxCellBudget) {
  const parser = new SaxesParser();
  let depth = 0;
  let mergedRanges = 0;
  let namedRange: string | null = null;

  parser.on("opentag", ({ name: qualifiedName, attributes }) => {
    const name = qualifiedName.slice(qualifiedName.lastIndexOf(":") + 1);
    if (++depth > MAX_XML_DEPTH || (depth === 1 && name !== kind)) outsideWorkbookLimits();
    if (kind === "workbook") {
      if (name === "definedName" && attributes.name !== "_xlnm.Print_Area" && attributes.name !== "_xlnm.Print_Titles") {
        namedRange = "";
      }
      return;
    }

    switch (name) {
      case "row":
        boundedPosition(attributes.r, MAX_ROWS_PER_SHEET);
        break;
      case "c":
        cellPosition(attributes.r);
        reserveCells(budget, 1);
        break;
      case "col":
        if (boundedPosition(attributes.min, MAX_WORKSHEET_COLUMNS) > boundedPosition(attributes.max, MAX_WORKSHEET_COLUMNS)) {
          outsideWorkbookLimits();
        }
        break;
      case "mergeCell":
        if (++mergedRanges > MAX_MERGED_RANGES_PER_SHEET) outsideWorkbookLimits();
        reserveRange(budget, attributes.ref ?? "");
        break;
      case "dataValidation":
        for (const ref of (attributes.sqref ?? "").trim().split(/\s+/)) reserveRange(budget, ref);
        break;
    }
  });
  const captureText = (value: string) => {
    if (namedRange === null) return;
    if (namedRange.length + value.length > 2048) outsideWorkbookLimits();
    namedRange += value;
  };
  parser.on("text", captureText);
  parser.on("cdata", captureText);
  parser.on("closetag", ({ name }) => {
    depth--;
    const localName = name.slice(name.lastIndexOf(":") + 1);
    if (localName === "definedName" && namedRange !== null) {
      reserveDefinedName(budget, namedRange);
      namedRange = null;
    }
  });
  parser.on("doctype", outsideWorkbookLimits);
  parser.write(xml).close();
}

export function createXlsxCellBudget(): XlsxCellBudget {
  return { remaining: MAX_TOTAL_CELLS };
}
