import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";

describe("Writing data-processing disclosure", () => {
  it("keeps provider disclosure on the Privacy page", () => {
    const html = renderToStaticMarkup(createElement(PrivacyPage));

    expect(html).toContain("Dùng tính năng nhận xét Writing tự động");
    expect(html).toContain("Cloudflare Workers AI");
    expect(html).toContain("Bạn nên tránh đưa tên thật, số điện thoại");
  });

  it("records automated Writing processing in Terms and links to Privacy", () => {
    const html = renderToStaticMarkup(createElement(TermsPage));

    expect(html).toContain("nhận xét Writing tự động");
    expect(html).toContain("dịch vụ bên thứ ba");
    expect(html).toContain('href="/privacy"');
  });
});
