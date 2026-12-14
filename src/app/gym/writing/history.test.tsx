import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const mocks = vi.hoisted(() => ({
  user: vi.fn(), requireUser: vi.fn(), history: vi.fn(), latest: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, requireUser: mocks.requireUser }));
vi.mock("@/lib/prisma", () => ({
  prisma: { writingSubmission: { findMany: mocks.history }, $queryRaw: mocks.latest },
}));

import GymWritingHistoryPage from "./history/page";
import GymWritingPage from "./page";

const learner = { id: "learner" };

describe("Gym Writing history", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.user.mockResolvedValue(learner);
    mocks.requireUser.mockResolvedValue(learner);
    mocks.latest.mockResolvedValue([]);
  });

  it("offers history before choosing a level without reading any Writing submissions", async () => {
    const html = renderToStaticMarkup(await GymWritingPage());
    expect(html).toContain('href="/gym/writing/history"');
    expect(html).toContain("Bài viết đã lưu");
    expect(html).toContain("Vui lòng chọn cấp học");
    expect(html).not.toContain("Danh sách bài luyện");
    expect(mocks.history).not.toHaveBeenCalled();
    expect(mocks.latest).not.toHaveBeenCalled();
  });

  it("loads only per-row results when a learner chooses a level", async () => {
    const html = renderToStaticMarkup(await GymWritingPage({ searchParams: Promise.resolve({ level: "THCS" }) }));
    expect(html).toContain('href="/gym/writing/history"');
    expect(html).toContain("Danh sách bài luyện");
    expect(mocks.latest).toHaveBeenCalledOnce();
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("reads a bounded history for the signed-in owner when they open it", async () => {
    mocks.history.mockResolvedValue([
      { id: "saved", promptSlug: "hsg-writing-thcs-repair-workshop-v1", createdAt: new Date(0) },
    ]);
    const html = renderToStaticMarkup(await GymWritingHistoryPage());
    expect(mocks.requireUser).toHaveBeenCalledExactlyOnceWith("/gym/writing/history");
    expect(mocks.history).toHaveBeenCalledExactlyOnceWith({
      where: { userId: learner.id },
      select: { id: true, promptSlug: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
    });
    expect(html).toContain("writingSubmission=saved#writing-grade-result");
    expect(html).toContain("[THCS] WRITING 1");
  });

  it("does not query any history when sign-in is required", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("SIGN_IN"));
    await expect(GymWritingHistoryPage()).rejects.toThrow("SIGN_IN");
    expect(mocks.history).not.toHaveBeenCalled();
  });
});
