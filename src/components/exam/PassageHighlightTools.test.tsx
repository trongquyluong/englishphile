import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PassageHighlightTools, VocabularyDetails } from "./PassageHighlightTools";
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

describe("vocabulary details", () => {
  const item = { id: "adapt", term: "adapt", level: null, pronunciation: null, meaning: "", meaningLanguage: "vi" } as const;

  it("omits empty metadata and shows one fallback when the meaning is blank", () => {
    const html = renderToStaticMarkup(<VocabularyDetails item={{ ...item, pronunciation: " / / ", partOfSpeech: " ", meaning: " " }} />);
    expect(html).toContain("adapt");
    expect(html).toContain("Chưa có nghĩa tiếng Việt.");
    expect(html).not.toMatch(/Anh–Mỹ|CEFR|<p[^>]*>\s*<\/p>|<span[^>]*>\s*<\/span>/);
  });

  it("keeps available metadata and an English definition beside the Vietnamese fallback", () => {
    const html = renderToStaticMarkup(<VocabularyDetails item={{ ...item, level: "B2", pronunciation: "/əˈdæpt/", partOfSpeech: "verb",
      meaning: "to adjust to a new situation", meaningLanguage: "en" }} />);
    expect(html).toContain("B2");
    expect(html).toContain("Anh–Mỹ /əˈdæpt/");
    expect(html).toContain('<span lang="en">verb</span>');
    expect(html).toContain('lang="en"');
    expect(html).toContain("to adjust to a new situation");
    expect(html).toContain("Chưa có nghĩa tiếng Việt.");
  });

  it("uses the Vietnamese meaning even when pronunciation is unavailable", () => {
    const html = renderToStaticMarkup(<VocabularyDetails item={{ ...item, meaning: "thích nghi" }} />);
    expect(html).toContain("thích nghi");
    expect(html).not.toContain("Chưa có");
  });
});
