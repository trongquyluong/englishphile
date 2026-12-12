import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), findMany: vi.fn(), transaction: vi.fn(), mocksCatalog: vi.fn() }));
vi.mock("@/lib/timed-mock/service", () => ({ getPlayableMockCatalog: mocks.mocksCatalog }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", async importOriginal => ({
  ...await importOriginal<typeof import("next/navigation")>(),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/prisma", () => ({ prisma: { contest: { findMany: mocks.findMany }, $transaction: mocks.transaction } }));
import ContestsPage from "@/app/contests/page";

const safe = {
  id: "safe", slug: "safe", title: "Safe contest", contestType: "PAST_EXAM", status: "LIVE", visibility: "PUBLIC",
  startsAt: null, endsAt: null, durationMinutes: null, description: null, _count: { problems: 0 }, attempts: [], problems: [], sections: [],
};
const hidden = { ...safe, id: "hidden", slug: "hidden", title: "Hidden Listening contest", sections: [{ skillType: "LISTENING", audioUrl: null, transcript: null, metadata: null, questions: [] }] };

describe("contest discovery Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.user.mockResolvedValue(null);
    mocks.findMany.mockResolvedValue([safe]);
    mocks.transaction.mockImplementation(async (fn: (tx: unknown) => unknown) => fn({ contest: { findMany: mocks.findMany } }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
  it("does not disclose any Listening contest when disabled", async () => {
    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({ level: "thcs" }) }));
    expect(html).toContain("Safe contest");
    expect(html).not.toContain("Hidden Listening contest");
  });
  it("preserves Listening contests when explicitly enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.findMany.mockResolvedValue([safe, hidden]);
    const html = renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve({ level: "thcs" }) }));
    expect(html).toContain("Hidden Listening contest");
  });

  it("uses the complete playable level for choices while matching state and province together", async () => {
    vi.stubEnv("TIMED_MOCK_ENABLED", "1");
    const timed = { ...safe, status: "ENDED", timedMockPaper: { contestId: "mock" } };
    mocks.findMany.mockResolvedValue([
      { ...timed, slug: "school-a", id: "a", title: "Hà Nội – Amsterdam", provinceCode: "ha-noi" },
      { ...timed, slug: "school-b", id: "b", title: "Sư phạm Hà Nội", provinceCode: "ha-noi" },
      { ...timed, slug: "national", id: "c", title: "HSG Quốc gia", provinceCode: null },
      { ...timed, slug: "unplayable", id: "d", title: "Đề không khả dụng", provinceCode: "quang-ninh" },
      { ...safe, slug: "live", id: "e", title: "Đề đang diễn ra", provinceCode: "hai-phong",
        contestType: "LIVE_CONTEST", _count: { problems: 1, sections: 0 } },
    ]);
    mocks.mocksCatalog.mockResolvedValue(new Map([["school-a", true], ["school-b", true], ["national", true]]));
    async function render(query: Record<string, string>) {
      return renderToStaticMarkup(await ContestsPage({ searchParams: Promise.resolve(query) }));
    }

    const all = await render({ level: "thpt" });
    expect(all).toContain("HSG Quốc gia");
    expect(all).not.toContain("Đề không khả dụng");
    const ended = await render({ level: "thpt", tab: "ended", province: "ha-noi" });
    expect(ended).toContain("Hà Nội – Amsterdam");
    expect(ended).toContain("Sư phạm Hà Nội");
    expect(ended).not.toContain("HSG Quốc gia");
    expect(ended).not.toContain("quang-ninh");
    expect(ended.match(/<option value="ha-noi"/g)).toHaveLength(1);
    expect(ended).toContain('<option value="hai-phong">Hải Phòng</option>');
    expect(ended).toContain('/contests?level=thcs&amp;tab=ended&amp;province=ha-noi');

    const empty = await render({ level: "thpt", tab: "ongoing", province: "ha-noi" });
    expect(empty).toContain("Không có đề phù hợp");
    expect(empty).toMatch(/href="\/contests\?level=thpt&amp;tab=ongoing"[^>]*>Bỏ lọc tỉnh\/thành/);
    await expect(render({ level: "thpt", tab: "ended", province: "quang-ninh" })).rejects.toMatchObject({
      digest: expect.stringContaining("/contests?level=thpt&tab=ended"),
    });
    expect(await render({ tab: "ended" })).not.toContain('id="contest-province"');
  });
});
