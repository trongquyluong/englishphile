import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findContestByIdOrSlug: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("@/lib/contests", () => ({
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
        user: { username: "minhanh", fullName: "Minh Anh", displayName: "Minh Anh" },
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
    expect(query.include.user.select).toEqual({
      username: true,
      fullName: true,
      displayName: true,
    });
    expect(html).toContain("minhanh");
    expect(html).toContain("18/20");
    expect(html).not.toContain("owner@example.test");
  });
});
