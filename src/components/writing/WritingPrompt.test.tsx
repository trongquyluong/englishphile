import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { WritingPrompt } from "./WritingPrompt";

const chart = "/images/exams/chon-dtqg-2026-2027/chon-dtqg-tieng-anh-dong-nai-2026-2027-w1-1.png";

it("keeps chart media and a keyboard-scrollable data table outside the contest question heading", () => {
  const text = [
    "Summarise the information below.", "", "![Trips by age group](" + chart + ")", "",
    "| Group | 2026 |", "| --- | ---: |", "| Ages 18–24 | 65% |",
  ].join("\n");
  const html = renderToStaticMarkup(<WritingPrompt text={text} heading={value => <h2 id="question">{value}</h2>} />);
  expect(html).toContain('<h2 id="question">Summarise the information below.</h2>');
  expect(html).toContain('src="' + chart + '"');
  expect(html).toContain('alt="Trips by age group"');
  expect(html).toMatch(/<img[^>]*\bwidth="\d+"[^>]*\bheight="\d+"/u);
  expect(html).toContain('tabindex="0"');
  expect(html).toContain('scope="col"');
  expect(html).toContain('scope="row"');
  expect(html).toContain("65%");
});

it("renders unsupported images, raw HTML, and an inconsistent table as inert text", () => {
  const text = [
    "![Outside](https://example.com/exam.png)",
    "![Traversal](/images/exams/chon-dtqg-2026-2027/../private.png)",
    '<img src="/private.png" alt="Plain example">',
    "| Group | 2026 |", "| --- | --- |", "| Missing value |",
  ].join("\n");
  const html = renderToStaticMarkup(<WritingPrompt text={text} />);
  expect(html).not.toContain("<img");
  expect(html).not.toContain("<table");
  expect(html).toContain("&lt;img");
  expect(html).toContain("![Outside](https://example.com/exam.png)");
  expect(html).toContain("| Missing value |");
});
