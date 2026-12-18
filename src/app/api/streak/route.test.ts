import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { POST } from "./activity/route";

const mocks = vi.hoisted(() => ({
  user: vi.fn(), origin: vi.fn(), limit: vi.fn(), summary: vi.fn(), record: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user }));
vi.mock("@/lib/security/request-origin", () => ({
  validateRequestOrigin: mocks.origin, getOriginErrorMessage: () => "Yêu cầu không hợp lệ.",
}));
vi.mock("@/lib/security/rate-limit", () => ({ checkConfiguredRateLimit: mocks.limit }));
vi.mock("@/lib/streak/service", () => ({ getUserStreakSummary: mocks.summary, recordDailyActivity: mocks.record }));

const streakRequest = (query = "") => new Request("https://example.test/api/streak" + query);
const activity = (body: unknown) => new Request("https://example.test/api/streak/activity", {
  method: "POST", body: JSON.stringify(body),
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: "learner" });
  mocks.origin.mockResolvedValue({ valid: true });
  mocks.limit.mockResolvedValue({ status: "allowed" });
});

describe("streak routes", () => {
  it("requires authentication for reads and writes", async () => {
    mocks.user.mockResolvedValue(null);
    expect((await GET(streakRequest())).status).toBe(401);
    expect((await POST(activity({ source: "vocabulary" }))).status).toBe(401);
    expect(mocks.summary).not.toHaveBeenCalled();
    expect(mocks.record).not.toHaveBeenCalled();
  });

  it("reads the signed-in learner's summary with the requested range and private cache policy", async () => {
    mocks.summary.mockResolvedValue({ currentStreak: 3 });
    const response = await GET(streakRequest("?days=365&userId=other"));
    expect(await response.json()).toEqual({ currentStreak: 3 });
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(mocks.summary).toHaveBeenCalledWith("learner", 365);
    await GET(streakRequest());
    expect(mocks.summary).toHaveBeenLastCalledWith("learner", 112);
  });

  it("rejects invalid ranges and handles an unavailable streak store", async () => {
    expect((await GET(streakRequest("?days=29"))).status).toBe(400);
    expect((await GET(streakRequest("?days=366"))).status).toBe(400);
    expect((await GET(streakRequest("?days=30.5"))).status).toBe(400);
    expect(mocks.summary).not.toHaveBeenCalled();
    mocks.summary.mockResolvedValue(null);
    expect((await GET(streakRequest("?days=30"))).status).toBe(503);
  });

  it("records only vocabulary activity for the signed-in learner", async () => {
    expect((await POST(activity({ source: "gym" }))).status).toBe(400);
    expect((await POST(activity({ source: "vocabulary", userId: "other" }))).status).toBe(400);
    expect(mocks.record).not.toHaveBeenCalled();
    expect((await POST(activity({ source: "vocabulary" }))).status).toBe(200);
    expect(mocks.record).toHaveBeenCalledExactlyOnceWith("learner", "vocabulary");
  });

  it("rejects cross-origin and rate-limited writes before recording activity", async () => {
    mocks.origin.mockResolvedValueOnce({ valid: false });
    expect((await POST(activity({ source: "vocabulary" }))).status).toBe(403);
    expect(mocks.user).not.toHaveBeenCalled();
    mocks.limit.mockResolvedValue({ status: "rate-limited", retryAfterSeconds: 18 });
    const response = await POST(activity({ source: "vocabulary" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("18");
    expect(mocks.record).not.toHaveBeenCalled();
  });
});
