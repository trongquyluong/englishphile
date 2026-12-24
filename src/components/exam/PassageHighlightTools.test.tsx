import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PassageHighlightTools } from "./PassageHighlightTools";
import type { PassageSelection } from "./passage-selection";

describe("passage tools by exam mode", () => {
  const selection = { start: 0, end: 10, text: "resilience", anchor: {} as Range } satisfies PassageSelection;
  const props = { selection, paint: vi.fn(), remove: vi.fn(), close: vi.fn() };

  it("renders only highlight actions while taking the exam", () => {
    const html = renderToStaticMarkup(<PassageHighlightTools {...props} review={false} />);
    expect(html).toContain("Tô vàng");
    expect(html).toContain("Tô xanh lá");
    expect(html).toContain("Tô xanh dương");
    expect(html).not.toContain("Tra &amp; Lưu SRS");
  });

  it("renders lookup for words or short phrases only after submission", () => {
    expect(renderToStaticMarkup(<PassageHighlightTools {...props} review />)).toContain("Tra &amp; Lưu SRS");
    const longSelection = { ...selection, text: "one two three four five" };
    expect(renderToStaticMarkup(<PassageHighlightTools {...props} selection={longSelection} review />)).not.toContain("Tra &amp; Lưu SRS");
  });
});
