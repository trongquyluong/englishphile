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
