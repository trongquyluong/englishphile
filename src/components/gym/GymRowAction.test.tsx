import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GymRowAction } from "./GymRowAction";

describe("timed Gym catalog actions", () => {
  it("opens a new attempt from a completed row", () => {
    const html = renderToStaticMarkup(<GymRowAction href="/problems/reading" attempted timed={{ active: false }} />);
    expect(html).toContain('href="/problems/reading?retry=1"');
    expect(html).toContain("Làm lại");
  });

  it("gives an active attempt priority over the completed result", () => {
    const html = renderToStaticMarkup(<GymRowAction href="/problems/listening" attempted timed={{ active: true }} />);
    expect(html).toContain('href="/problems/listening"');
    expect(html).toContain("Tiếp tục");
  });
});
