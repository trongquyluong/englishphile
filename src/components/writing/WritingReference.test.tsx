import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ReportChart, reportSeries, WritingReference } from "./WritingReference";

const source = {
  kind: "data" as const, title: "Transport", unit: "Percentage points",
  columns: ["City", "2025", "Change"],
  rows: [["City A", "33.2%", "−5.4"], ["City B", "1,123", "—"]],
};

it("renders a semantic table and the available report display modes", () => {
  const html = renderToStaticMarkup(<WritingReference source={source} report />);
  expect(html).toContain("<table");
  expect(html).toContain('scope="col"');
  expect(html).toContain('scope="row"');
  expect(html).toContain("Biểu đồ");
  expect(html).toContain("Cả hai");
  expect(html).toContain("33.2%");
});

it("prepares chart series with signed values, thousands and missing cells", () => {
  expect(reportSeries(source).map(row => row.values.map(cell => cell.value))).toEqual([[33.2, -5.4], [1123, null]]);
  const html = renderToStaticMarkup(<ReportChart source={source} />);
  expect(html.match(/<svg/g)).toHaveLength(4);
  expect(html).toContain("−5.4");
  expect(html).not.toContain("NaN");
});
