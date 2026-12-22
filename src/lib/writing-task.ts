export type WritingLength =
  | { kind: "target" | "range"; min: number; max: number }
  | { kind: "minimum"; min: number };

export function readWritingLength(value?: string): WritingLength | undefined {
  const match = value?.trim().match(/^(\d+)(?:\s*[–-]\s*(\d+)|(\+))(?:\s+từ)?$/u);
  if (!match) return undefined;
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (match[3]) return { kind: "minimum", min };
  return max >= min ? { kind: "target", min, max } : undefined;
}

export function describeWritingLength(length: WritingLength): string {
  if (length.kind === "minimum") return `Tối thiểu ${length.min} từ`;
  const range = `${length.min}–${length.max} từ`;
  return length.kind === "target" ? `Mục tiêu ${range}` : `Yêu cầu ${range}`;
}

const writingWords = new Intl.Segmenter("vi", { granularity: "word" });

export function truncateAtWordBoundary(value: string, max: number): string {
  const text = value.trim();
  if (text.length <= max) return text;
  let boundary = 0;
  for (const { index, segment } of writingWords.segment(text)) {
    if (index + segment.length > max) break;
    boundary = index + segment.length;
  }
  return text.slice(0, boundary).trimEnd();
}

export function writingParagraphs(text: string) {
  // Textareas use line breaks for paragraph boundaries. Keep original UTF-16
  // offsets for evidence, including CRLF and Unicode in historical answers.
  return Array.from(text.matchAll(/[^\r\n]+/g))
    .filter(match => match[0].trim())
    .map((match, index) => ({ id: index + 1, text: match[0], start: match.index }));
}

export function locateWritingExcerpt(text: string, excerpt: string) {
  if (!excerpt.trim()) return null;
  const index = text.indexOf(excerpt);
  if (index >= 0) {
    return text.indexOf(excerpt, index + 1) === -1
      ? { start: index, end: index + excerpt.length }
      : { start: null, end: null };
  }

  const normalize = (value: string) => value.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
  const needle = normalize(excerpt).trim();
  const normalized = normalize(text);
  const match = normalized.indexOf(needle);
  if (match === -1) return null;
  if (normalized.indexOf(needle, match + 1) !== -1) return { start: null, end: null };

  // Each whitespace run represents one normalized character. Match indices
  // still point to the original UTF-16 spans used by the review UI.
  const tokens = Array.from(text.matchAll(/\s+|\S/g));
  const last = tokens[match + needle.length - 1];
  return { start: tokens[match].index, end: last.index + last[0].length };
}
