import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ contest: vi.fn(), attempts: vi.fn() }));
vi.mock("@/lib/contests", () => ({ contestPublishedLinksWhere: {}, findContestByIdOrSlug: mocks.contest }));
vi.mock("@/lib/prisma", () => ({ prisma: { contestAttempt: { findMany: mocks.attempts } } }));
import ContestLeaderboardPage from "./page";

describe("historical contest leaderboard Listening boundary", () => {
  beforeEach(() => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    mocks.contest.mockResolvedValue({ id: "contest", slug: "contest", title: "Kỳ thi", visibility: "PUBLIC", status: "LIVE" });
    mocks.attempts.mockResolvedValue([]);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("fails closed without loading historical scores when disabled", async () => {
    const html = renderToStaticMarkup(await ContestLeaderboardPage({ params: Promise.resolve({ id: "contest" }) }));
    expect(html).toContain("Bảng xếp hạng tạm thời chưa khả dụng");
    expect(mocks.attempts).not.toHaveBeenCalled();
  });

  it("preserves leaderboard behavior when enabled", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    await ContestLeaderboardPage({ params: Promise.resolve({ id: "contest" }) });
    expect(mocks.attempts).toHaveBeenCalledOnce();
  });
});
