export const highlightColors = ["yellow", "green", "blue"] as const;
export type HighlightColor = (typeof highlightColors)[number];
export type TextOffsets = { start: number; end: number };
export type PassageHighlight = TextOffsets & { id: string; color: HighlightColor };

// Offsets use UTF-16, the same coordinates as DOM Range and String.slice.
function validOffsets({ start, end }: TextOffsets, text: string) {
  const splitsSurrogate = (offset: number) => /[\ud800-\udbff]/.test(text.charAt(offset - 1)) &&
    /[\udc00-\udfff]/.test(text.charAt(offset));
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 &&
    start < end && end <= text.length && !splitsSurrogate(start) && !splitsSurrogate(end);
}

export function paintHighlight(highlights: readonly PassageHighlight[], next: PassageHighlight, text: string) {
  if (!validOffsets(next, text)) return highlights;
  const pieces: PassageHighlight[] = [next];
  for (const highlight of highlights) {
    if (highlight.end <= next.start || highlight.start >= next.end) {
      pieces.push(highlight);
    } else {
      if (highlight.start < next.start) pieces.push({ ...highlight, end: next.start });
      if (highlight.end > next.end) pieces.push({
        ...highlight,
        id: highlight.start < next.start ? `${next.id}-right` : highlight.id,
        start: next.end,
      });
    }
  }
  const merged: PassageHighlight[] = [];
  for (const piece of pieces.sort((left, right) => left.start - right.start)) {
    const previous = merged.at(-1);
    if (previous?.end === piece.start && previous.color === piece.color) previous.end = piece.end;
    else merged.push({ ...piece });
  }
  return merged;
}

export function removeHighlight(highlights: readonly PassageHighlight[], id: string) {
  return highlights.filter((highlight) => highlight.id !== id);
}

export function readHighlights(raw: string, text: string): readonly PassageHighlight[] {
  try {
    const saved: unknown = JSON.parse(raw);
    if (!Array.isArray(saved)) return [];
    const highlights: PassageHighlight[] = [];
    const ids = new Set<string>();
    for (const item of saved) {
      if (!item || typeof item.id !== "string" || !item.id || ids.has(item.id) ||
        !highlightColors.includes(item.color) || !validOffsets(item, text) ||
        item.start < (highlights.at(-1)?.end ?? 0)) continue;
      ids.add(item.id);
      highlights.push({ id: item.id, start: item.start, end: item.end, color: item.color });
    }
    return highlights;
  } catch {
    return [];
  }
}

export function highlightPieces(text: string, start: number, highlights: readonly PassageHighlight[]) {
  const end = start + text.length;
  const pieces: { text: string; start: number; highlight?: PassageHighlight }[] = [];
  let cursor = start;
  for (const highlight of highlights) {
    if (highlight.start >= end) break;
    if (highlight.end <= cursor) continue;
    const from = Math.max(cursor, highlight.start);
    const to = Math.min(end, highlight.end);
    if (cursor < from) pieces.push({ text: text.slice(cursor - start, from - start), start: cursor });
    pieces.push({ text: text.slice(from - start, to - start), start: from, highlight });
    cursor = to;
  }
  if (cursor < end) pieces.push({ text: text.slice(cursor - start), start: cursor });
  return pieces;
}

export function highlightStorageKey(scopeId: string, text: string) {
  // The same published passage can have different question IDs in taking and review.
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return `ep:highlights:${encodeURIComponent(scopeId)}:${text.length}-${(hash >>> 0).toString(36)}`;
}
