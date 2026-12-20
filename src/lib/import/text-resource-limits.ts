import {
  MAX_FILE_SIZE_BYTES, MAX_IMPORT_FILENAME_LENGTH, MAX_IMPORT_JSON_DEPTH,
  MAX_IMPORT_JSON_ITEMS, MAX_IMPORT_JSON_NODES, MAX_IMPORT_STRING_LENGTH,
} from "@/lib/import/resource-limits";

export class ImportTextLimitExceeded extends Error {
  constructor(message = "Dữ liệu import vượt giới hạn kích thước hoặc cấu trúc.") { super(message); }
}

export function assertImportFileSize(text: string) {
  if (text.length > MAX_FILE_SIZE_BYTES || Buffer.byteLength(text, "utf8") > MAX_FILE_SIZE_BYTES) {
    throw new ImportTextLimitExceeded("Mỗi file JSON/CSV chỉ được tối đa 2 MiB.");
  }
}

export function isImportFileName(name: string) {
  return name.length > 0 && name.length <= MAX_IMPORT_FILENAME_LENGTH &&
    !name.includes("/") && !name.includes("\\") && !/[\x00-\x1f\x7f]/.test(name);
}

/** Bound structural fan-out before JSON.parse builds the object graph. */
export function parseBoundedImportJson(text: string, maxStringLength = MAX_IMPORT_STRING_LENGTH): unknown {
  const stack: { close: string; commas: number }[] = [];
  let stringStart = -1;
  let nodes = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (stringStart !== -1) {
      if (i - stringStart - 1 > maxStringLength * 6) throw new ImportTextLimitExceeded();
      if (char === "\\") i++;
      else if (char === '"') stringStart = -1;
    } else if (char === '"') {
      stringStart = i;
    } else if (char === "{" || char === "[") {
      stack.push({ close: char === "{" ? "}" : "]", commas: 0 });
      if (++nodes > MAX_IMPORT_JSON_NODES || stack.length > MAX_IMPORT_JSON_DEPTH) throw new ImportTextLimitExceeded();
    } else if (char === "}" || char === "]") {
      if (stack.pop()?.close !== char) throw new SyntaxError("Invalid JSON structure");
    } else if (char === "," && stack.length) {
      if (++stack[stack.length - 1].commas >= MAX_IMPORT_JSON_ITEMS || ++nodes > MAX_IMPORT_JSON_NODES) {
        throw new ImportTextLimitExceeded();
      }
    }
  }
  if (stack.length || stringStart !== -1) throw new SyntaxError("Invalid JSON structure");
  const value: unknown = JSON.parse(text);
  assertImportJsonValue(value, maxStringLength);
  return value;
}

export function assertImportJsonValue(value: unknown, maxStringLength = MAX_IMPORT_STRING_LENGTH) {
  let remaining = MAX_IMPORT_JSON_NODES;
  function visit(node: unknown, depth: number) {
    if (--remaining < 0 || depth > MAX_IMPORT_JSON_DEPTH) throw new ImportTextLimitExceeded();
    if (typeof node === "string" && node.length > maxStringLength) throw new ImportTextLimitExceeded();
    if (Array.isArray(node)) {
      if (node.length > MAX_IMPORT_JSON_ITEMS) throw new ImportTextLimitExceeded();
      for (const item of node) visit(item, depth + 1);
    } else if (node && typeof node === "object") {
      const entries = Object.entries(node);
      if (entries.length > MAX_IMPORT_JSON_ITEMS) throw new ImportTextLimitExceeded();
      for (const [key, child] of entries) {
        if (key.length > MAX_IMPORT_FILENAME_LENGTH) throw new ImportTextLimitExceeded();
        visit(child, depth + 1);
      }
    }
  }
  visit(value, 0);
}
