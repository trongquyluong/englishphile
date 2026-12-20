import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findContestByIdOrSlug: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/contests", () => ({
  contestPublishedLinksWhere: {},
  findContestByIdOrSlug: mocks.findContestByIdOrSlug,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { contestAttempt: { findMany: mocks.findMany } },
}));

import ContestLeaderboardPage from "./page";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("ContestLeaderboardPage learner-only filter", () => {
  it("excludes ADMIN and configured OWNER_EMAIL accounts from public leaderboards while never selecting email", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    vi.stubEnv("OWNER_EMAIL", "Owner@Example.TEST");
    mocks.findContestByIdOrSlug.mockResolvedValue({
      id: "contest-1",
      slug: "contest-chuyen-mo-man",
      title: "Contest Chuyên — 20 câu / 30 phút",
      visibility: "PUBLIC",
      status: "LIVE",
    });
    mocks.findMany.mockResolvedValue([
      {
        id: "att-student",
        score: 18,
        total: 20,
        timeSpentSeconds: 900,
        status: "SUBMITTED",
        user: { profile: { leaderboardName: "minh_anh" } },
      },
      {
        id: "att-legacy",
        score: 15,
        total: 20,
        timeSpentSeconds: 780,
        status: "SUBMITTED",
        user: { profile: null, username: "legacy_profile", fullName: "Private Full Name", displayName: "Private Display", email: "learner@example.test" },
      },
    ]);

    const html = renderToStaticMarkup(
      await ContestLeaderboardPage({ params: Promise.resolve({ id: "contest-chuyen-mo-man" }) }),
    );

    const query = mocks.findMany.mock.calls[0][0];
    expect(query.where.user).toEqual({
      role: "STUDENT",
      NOT: { email: { equals: "owner@example.test", mode: "insensitive" } },
    });
    expect(query.select.user).toEqual({ select: { profile: { select: { leaderboardName: true } } } });
    expect(html).toContain("minh_anh");
    expect(html).toContain("Học viên ẩn danh");
    expect(html).toContain("15/20");
    expect(html).toContain("13:00");
    expect(html).not.toMatch(/legacy_profile|Private Full Name|Private Display|learner@example\.test/);
    expect(html).toContain("18/20");
    expect(html).not.toContain("owner@example.test");
  });
});
