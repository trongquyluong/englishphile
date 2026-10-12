import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  calls: [] as string[],
  feature: vi.fn(),
  requireAdmin: vi.fn(),
  listSessions: vi.fn(),
  notFound: vi.fn(),
  diagnoseSnapshotProvenance: vi.fn(),
}));

vi.mock("@/lib/listening-review/feature", () => ({
  requireListeningReviewFeature: mocks.feature,
}));
vi.mock("@/lib/auth/session", () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock("@/lib/listening-review/service", () => ({
  createListeningReviewService: () => ({ listSessions: mocks.listSessions }),
}));
vi.mock("next/navigation", () => ({ notFound: mocks.notFound }));
vi.mock("@/app/admin/listening-review/actions", () => ({
  diagnoseListeningSnapshotProvenanceAction: mocks.diagnoseSnapshotProvenance,
  createListeningReviewSessionAction: vi.fn(),
}));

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
    mocks.listSessions.mockImplementation(async () => {
      mocks.calls.push("list");
      return { sessions: [{
        sessionId: "session-in-review",
        state: "IN_REVIEW",
        version: 7,
        updatedAt: "2026-08-22T01:00:00.000Z",
        assignedRoles: ["CONTENT_REVIEWER", "DELIVERY_REVIEWER"],
        canManageLifecycle: true,
      }, {
        sessionId: "session-finalized",
        state: "FINALIZED",
        version: 12,
        updatedAt: "2026-08-21T01:00:00.000Z",
        assignedRoles: ["CONTENT_REVIEWER"],
        canManageLifecycle: false,
      }], truncated: true };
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
    expect(mocks.listSessions).not.toHaveBeenCalled();
  });

  it("chạy feature guard, admin, truy vấn hữu hạn rồi kết xuất phiên có liên kết an toàn", async () => {
    const html = renderToStaticMarkup(await ListeningReviewPage());

    expect(mocks.calls).toEqual(["feature", "admin", "list"]);
    expect(mocks.listSessions).toHaveBeenCalledWith({ actorUserId: "admin-1" });
    expect(html).toContain("Tạo phiên duyệt Listening");
    expect(html).toContain("Kiểm tra nguồn phiên duyệt");
    expect(html).toContain('name="payload"');
    expect(html).toContain("Bắt đầu từ đúng tám câu hỏi chuẩn");
    expect(html).toContain("Các phiên hiện có");
    expect(html).toContain("Đang duyệt");
    expect(html).toContain("Đã hoàn tất");
    expect(html).toContain('href="/admin/listening-review/session-in-review"');
    expect(html).toContain("Tiếp tục duyệt");
    expect(html).toContain("Mở lịch sử");
    expect(html).toContain("Còn các phiên cũ hơn");
    expect(html).not.toContain("creatorUserId");
    expect(html).not.toContain("reviewerCode");
  });
});
