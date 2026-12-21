import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { MockResult } from "./MockResult";

it("keeps the pending score and grading action without the provider line", () => {
  const html = renderToStaticMarkup(<MockResult result={{ paperVersion: "1", sections: [
    { category: "READING", points: 54, max: 65 },
  ], max: 80, total: null, writing: [], pending: "waiting" }}
    writing={[]} grading={false} scoreScale={1} excludedListening={true}
    href="/contests/synthetic/mock/review/attempt" busy={false} durationMinutes={150}
    onGrade={() => {}} onRefresh={() => {}} onStart={() => {}} />);
  expect(html).toContain("Chờ chấm phần Viết");
  expect(html).toContain("Chấm phần Viết");
  expect(html).toContain("Điểm sơ bộ");
  expect(html).not.toContain("Cloudflare Workers AI");
});

it("shows the review and new attempt actions for finished Writing without a grading button", () => {
  const html = renderToStaticMarkup(<MockResult result={{ paperVersion: "1", sections: [
    { category: "WRITING", points: 14, max: 15 },
  ], max: 15, total: 14, writing: [], pending: null }}
    writing={[{ id: "essay", title: "Bài viết", status: "graded", max: 15, points: 14, criteria: [], summary: null }]}
    grading={false} scoreScale={1} excludedListening={true}
    href="/contests/synthetic/mock/review/attempt" busy={false} durationMinutes={150}
    onGrade={() => {}} onRefresh={() => {}} onStart={() => {}} />);
  expect(html).toContain("Xem nhận xét bài viết");
  expect(html).toContain("Bắt đầu lượt mới");
  expect(html).not.toMatch(/Chấm phần Viết|Chấm lại|Thử chấm lại/);
});
