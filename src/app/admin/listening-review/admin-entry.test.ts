import { readFile } from "node:fs/promises";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  enabled: false,
  decide: vi.fn(),
  requireAdmin: vi.fn(),
  count: vi.fn(async () => 0),
  findMany: vi.fn(async () => []),
}));

vi.mock("@/lib/listening-review/feature", () => ({
  decideListeningReviewFeature: mocks.decide,
}));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { count: mocks.count }, question: { count: mocks.count }, submission: { count: mocks.count }, sourceCollection: { count: mocks.count },
    contentPack: { count: mocks.count }, importBatch: { count: mocks.count, findMany: mocks.findMany }, problem: { count: mocks.count, findMany: mocks.findMany },
  },
}));

import AdminPage from "@/app/admin/page";

describe("lối vào bàn duyệt từ trang quản trị", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.enabled = false;
    mocks.requireAdmin.mockResolvedValue({ id: "admin-1", role: "ADMIN" });
    mocks.decide.mockImplementation(() => mocks.enabled
      ? { enabled: true, reason: "ENABLED" }
      : { enabled: false, reason: "FLAG_OFF" });
  });

  it("không truy vấn workflow và chỉ hiện liên kết khi quyết định thuần cho phép", async () => {
    const disabledHtml = renderToStaticMarkup(await AdminPage());
    expect(disabledHtml).not.toContain("/admin/listening-review");

    mocks.enabled = true;
    const enabledHtml = renderToStaticMarkup(await AdminPage());
    expect(enabledHtml).toContain("/admin/listening-review");
    expect(enabledHtml).toContain("Bàn duyệt Listening");
    expect(mocks.decide).toHaveBeenCalledTimes(2);
  });

  it("giữ tệp trang quản trị ở UTF-8 không BOM và có newline cuối tệp", async () => {
    const bytes = await readFile(new URL("../page.tsx", import.meta.url));

    expect(Array.from(bytes.subarray(0, 3))).not.toEqual([0xef, 0xbb, 0xbf]);
    expect(() => new TextDecoder("utf-8", { fatal: true }).decode(bytes)).not.toThrow();
    expect(bytes.at(-1)).toBe(0x0a);
  });
});
