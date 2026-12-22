import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const mocks = vi.hoisted(() => ({ user: vi.fn(), query: vi.fn(), transaction: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/gym/contest-projection.server", () => ({ getContestPracticeIndex: async () => [], contestPracticeSupplement: vi.fn() }));
vi.mock("@/lib/diagnostic", () => ({ hasCompletedDiagnostic: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: mocks.query, $transaction: mocks.transaction } }));

import GymReadingPage from "./page";

describe("Reading level selection", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it.each(["0", "1"])("uses one native count query before selecting a level (Listening flag %s)", async flag => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", flag);
    mocks.user.mockResolvedValue(null);
    mocks.query.mockResolvedValue([{ level: "THCS", count: 15 }, { level: "THPT", count: 3 }]);
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(html).toContain("Vui lòng chọn cấp học");
    expect(html).toContain("18 bài khả dụng");
    expect(html).toContain("THCS · 15 bài");
    expect(html).toContain("THPT · 3 bài");
    expect(html).not.toContain("Danh sách bài luyện");
    expect(html).not.toContain('href="/problems?mode=reading"');
    expect(html).toContain('href="/diagnostic"');
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledOnce();
    const sql = mocks.query.mock.calls[0][1].sql;
    expect(sql).toContain("EXISTS");
    expect(sql).toContain("'PUBLISHED'");
    if (flag === "0") {
      expect(sql).toContain("NOT EXISTS");
      expect(sql).toContain("q.metadata <> 'null'::jsonb");
    }
  });
});
