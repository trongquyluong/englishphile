import type { TextOffsets } from "./passage-highlights";

export type PassageSelection = TextOffsets & { anchor: HTMLElement | Range; text: string; markId?: string };

export function getPassageSelection(article: HTMLElement): PassageSelection | undefined {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return;
  const range = selection.getRangeAt(0);
  const flowFor = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest("[data-passage-flow]");
  const flow = flowFor(range.startContainer);
  if (!flow || flow !== flowFor(range.endContainer) || !article.contains(flow)) return;

  const offsets: TextOffsets[] = [];
  for (const span of flow.querySelectorAll<HTMLElement>("[data-passage-offset]")) {
    if (flowFor(span) !== flow) continue;
    const node = span.firstChild;
    if (!(node instanceof Text) || !range.intersectsNode(node)) continue;
    const base = Number(span.dataset.passageOffset);
    const start = base + (node === range.startContainer ? range.startOffset : 0);
    const end = base + (node === range.endContainer ? range.endOffset : node.length);
    if (start < end) offsets.push({ start, end });
  }
  if (!offsets.length) return;
  const start = offsets[0].start;
  const end = offsets[offsets.length - 1].end;
  // A rendered gap label can contain the correct answer in review. It is not passage text.
  const crossesGap = [...flow.querySelectorAll(".exam-gap, .review-insertion")].some((gap) => range.intersectsNode(gap));
  return { start, end, anchor: range.cloneRange(), text: crossesGap ? "" : range.toString() };
}
