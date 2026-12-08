export type WritingLength =
  | { kind: "target" | "range"; min: number; max: number }
  | { kind: "minimum"; min: number };

export function describeWritingLength(length: WritingLength): string {
  if (length.kind === "minimum") return `Tối thiểu ${length.min} từ`;
  const range = `${length.min}–${length.max} từ`;
  return length.kind === "target" ? `Mục tiêu ${range}` : `Yêu cầu ${range}`;
}

export function writingParagraphs(text: string) {
  // Textareas use line breaks for paragraph boundaries. Keep original UTF-16
  // offsets for evidence, including CRLF and Unicode in historical answers.
  return Array.from(text.matchAll(/[^\r\n]+/g))
    .filter(match => match[0].trim())
    .map((match, index) => ({ id: index + 1, text: match[0], start: match.index }));
}

export function locateWritingExcerpt(text: string, excerpt: string) {
  const index = text.indexOf(excerpt);
  if (index === -1) return null;
  return text.indexOf(excerpt, index + 1) === -1
    ? { start: index, end: index + excerpt.length }
    : { start: null, end: null };
}
