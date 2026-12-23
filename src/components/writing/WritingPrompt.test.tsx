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

it("renders bold in column headers, year labels and data cells", () => {
  const text = [
    "| **Year** | Group |",
    "| :---: | --- |",
    "| **2002** | **Men** and **Women** |",
  ].join("\n");
  const html = renderToStaticMarkup(<WritingPrompt text={text} />);
  expect(html).toMatch(/<th[^>]*scope="col"[^>]*><strong>Year<\/strong><\/th>/u);
  expect(html).toMatch(/<th[^>]*scope="row"[^>]*><strong>2002<\/strong><\/th>/u);
  expect(html).toMatch(/<td[^>]*><strong>Men<\/strong> and <strong>Women<\/strong><\/td>/u);
  expect(html).not.toContain("**");
});

it("renders multiple bold phrases in a paragraph and leaves an unmatched marker literal", () => {
  const html = renderToStaticMarkup(<WritingPrompt text={"Compare **2002** with **2010**; see **notes"} />);
  expect(html).toContain("Compare <strong>2002</strong> with <strong>2010</strong>; see **notes");
});

it("preserves plain text and escaped markers", () => {
  const html = renderToStaticMarkup(<WritingPrompt text={"Plain text.\n\\**Literal** and *****."} />);
  expect(html).toContain("Plain text.\n\\**Literal** and *****.");
  expect(html).not.toContain("<strong");
});

it("escapes HTML-like text inside and outside strong elements and preserves escaped table pipes", () => {
  const text = [
    'Use **<script>example</script> & "quotes"** alongside <b>plain</b>.',
    "",
    "| Label | Value |",
    "| --- | --- |",
    "| A | **<script> & B \\| C** |",
  ].join("\n");
  const html = renderToStaticMarkup(<WritingPrompt text={text} />);
  expect(html).toContain("<strong>&lt;script&gt;example&lt;/script&gt; &amp; &quot;quotes&quot;</strong>");
  expect(html).toContain("&lt;b&gt;plain&lt;/b&gt;");
  expect(html).toContain("<strong>&lt;script&gt; &amp; B | C</strong>");
  expect(html).not.toContain("<script");
  expect(html).not.toContain("<b>");
});
