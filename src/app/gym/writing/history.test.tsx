import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectionFixture } from "@/lib/gym/contest-projection.fixture";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const mocks = vi.hoisted(() => ({
  user: vi.fn(), requireUser: vi.fn(), history: vi.fn(), latest: vi.fn(), contests: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, requireUser: mocks.requireUser }));
vi.mock("@/lib/prisma", () => ({
  prisma: { writingSubmission: { findMany: mocks.history }, $queryRaw: mocks.latest, contest: { findMany: mocks.contests } },
}));

vi.mock("@/lib/gym/catalog.server", async () => {
  const { matchCatalogFilters } = await import("@/lib/gym/catalog");
  return {
    getProblemCatalog: async (...args: Parameters<typeof import("@/lib/gym/catalog.server").getProblemCatalog>) => {
      const [, , filters, , entries = []] = args;
      const counts = { THCS: entries.filter(item => item.level === "THCS").length, THPT: entries.filter(item => item.level === "THPT").length };
      if (!filters.level) return { counts, pendingFilters: filters };
      const level = filters.level;
      const candidates = entries.filter(item => item.level === level);
      const rows = candidates.filter(item => matchCatalogFilters({ formats: [item.format], difficulty: item.difficulty }, filters)).map(item => item.row);
      return { counts, selected: { filters: { ...filters, level }, formats: new Set(candidates.map(item => item.format)), genres: new Set(), count: rows.length, page: 1, pages: 1, rows } };
    },
  };
});

import GymWritingHistoryPage from "./history/page";
import GymWritingPage from "./page";

const learner = { id: "learner" };

describe("Gym Writing history", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.user.mockResolvedValue(learner);
    mocks.requireUser.mockResolvedValue(learner);
    mocks.latest.mockResolvedValue([]);
    mocks.contests.mockResolvedValue([projectionFixture("THCS"), projectionFixture("THPT")]);
  });

  it("offers history and defaults to the THCS catalog, without querying full history", async () => {
    const html = renderToStaticMarkup(await GymWritingPage());
    expect(html).toContain('href="/gym/writing/history"');
    expect(html).toContain("Bài viết đã lưu");
    expect(html).toContain("4 đề THCS");
    expect(html).toContain("[THCS] Paragraph 1");
    expect(html).not.toContain("Buổi học sửa đồ ở trường");
    expect(mocks.history).not.toHaveBeenCalled();
    expect(mocks.latest).toHaveBeenCalledOnce();
  });

  it("loads only per-row results when a learner chooses a level", async () => {
    const html = renderToStaticMarkup(await GymWritingPage({ searchParams: Promise.resolve({ level: "THCS" }) }));
    expect(html).toContain('href="/gym/writing/history"');
    expect(html).toContain("4 đề THCS");
    expect(mocks.latest).toHaveBeenCalledOnce();
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("renders projected transformations in the Writing tabs without provenance", async () => {
    const html = renderToStaticMarkup(await GymWritingPage({ searchParams: Promise.resolve({ level: "THPT", format: "transformation" }) }));
    expect(html).toContain("[THPT] Sentence Transformation 1");
    expect(html).toContain("/gym/practice/contest/");
    expect(html).not.toContain("tỉnh thử nghiệm");
  });

  it("reads a bounded history for the signed-in owner when they open it", async () => {
    mocks.history.mockResolvedValue([
      { id: "saved", promptSlug: "hsg-writing-thcs-repair-workshop-v1", createdAt: new Date(0) },
    ]);
    const html = renderToStaticMarkup(await GymWritingHistoryPage());
    expect(mocks.requireUser).toHaveBeenCalledExactlyOnceWith("/gym/writing/history");
    expect(mocks.history).toHaveBeenCalledExactlyOnceWith({
      where: { userId: learner.id, NOT: { promptSlug: { startsWith: "mock-revision:" } } },
      select: { id: true, promptSlug: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
    });
    expect(html).toContain("writingSubmission=saved#writing-grade-result");
    expect(html).toContain("Buổi học sửa đồ ở trường");
  });

  it("does not query any history when sign-in is required", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("SIGN_IN"));
    await expect(GymWritingHistoryPage()).rejects.toThrow("SIGN_IN");
    expect(mocks.history).not.toHaveBeenCalled();
  });

  it("keeps a historical entry when the projected archive is withdrawn", async () => {
    mocks.history.mockResolvedValue([
      { id: "withdrawn", promptSlug: "contest-writing:withdrawn:essay", createdAt: new Date(0) },
    ]);
    const html = renderToStaticMarkup(await GymWritingHistoryPage());
    expect(html).toContain("writingSubmission=withdrawn#writing-grade-result");
    expect(html).toContain("Đề luyện hiện chưa khả dụng");
  });
});
