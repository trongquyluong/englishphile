import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  calls: [] as string[],
  feature: vi.fn(),
  requireAdmin: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock("@/lib/listening-review/feature", () => ({
  requireListeningReviewFeature: mocks.feature,
}));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));

import ListeningReviewPage from "@/app/admin/listening-review/page";

describe("trang vào bàn duyệt Listening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.calls.length = 0;
    mocks.feature.mockImplementation(() => { mocks.calls.push("feature"); });
    mocks.requireAdmin.mockImplementation(async () => {
      mocks.calls.push("admin");
      return { id: "admin-1", role: "ADMIN" };
    });
    mocks.notFound.mockImplementation(() => { throw new Error("NOT_FOUND"); });
  });

  it("trả 404 trước xác thực khi tính năng không khả dụng", async () => {
    mocks.feature.mockImplementation(() => {
      mocks.calls.push("feature");
      throw new Error("disabled");
    });

    await expect(ListeningReviewPage()).rejects.toThrow("NOT_FOUND");

    expect(mocks.calls).toEqual(["feature"]);
    expect(mocks.notFound).toHaveBeenCalledTimes(1);
    expect(mocks.requireAdmin).not.toHaveBeenCalled();
  });

  it("chạy feature guard trước admin và kết xuất biểu mẫu tạo phiên", async () => {
    const html = renderToStaticMarkup(await ListeningReviewPage());

    expect(mocks.calls).toEqual(["feature", "admin"]);
    expect(html).toContain("Tạo phiên duyệt Listening");
    expect(html).toContain('name="payload"');
    expect(html).toContain("Bắt đầu từ đúng tám câu hỏi chuẩn");
  });
});
