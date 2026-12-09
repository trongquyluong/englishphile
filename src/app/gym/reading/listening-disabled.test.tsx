import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.query }));
vi.mock("@/lib/diagnostic", () => ({ hasCompletedDiagnostic: mocks.query }));
vi.mock("@/lib/recommendations", () => ({ getPersonalizedRecommendations: mocks.query }));
vi.mock("@/lib/prisma", () => ({ prisma: { problem: { findMany: mocks.query } } }));

import GymReadingPage from "./page";

describe("Reading access when Listening is disabled", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

  it("offers the bounded Reading problem bank without querying unverified history", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "0");
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(html).toContain('href="/problems?mode=reading"');
    expect(html).not.toContain("Danh sách bài đọc tạm thời không khả dụng");
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("links to the full Reading bank when the featured list is capped", async () => {
    vi.stubEnv("LISTENING_LEARNER_ENABLED", "1");
    mocks.query.mockResolvedValueOnce(null).mockResolvedValueOnce([]);
    const html = renderToStaticMarkup(await GymReadingPage());
    expect(html).toContain('href="/problems?mode=reading"');
    expect(html).toContain("Xem tất cả bài đọc");
  });
});
