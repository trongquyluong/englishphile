import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAnalyticsPeriod } from "./period";
import { loadAdminAnalytics } from "./report";

const dependencies = vi.hoisted(() => ({
  requireContentAdmin: vi.fn(),
  query: vi.fn(),
  traffic: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ requireContentAdmin: dependencies.requireContentAdmin }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: dependencies.query } }));
vi.mock("@/lib/diagnostic-v2/feature", () => ({ diagnosticV2Enabled: () => false }));
vi.mock("./vercel", () => ({ getVercelTraffic: dependencies.traffic }));

const period = getAnalyticsPeriod("7", new Date("2026-12-08T08:00:00Z"));
describe("admin report boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    dependencies.requireContentAdmin.mockResolvedValue({ role: "ADMIN" });
    dependencies.query.mockResolvedValue([{ report: { learning: { learners: 5 } } }]);
    dependencies.traffic.mockResolvedValue({ status: "disconnected" });
  });

  it.each(["/auth/sign-in", "/unauthorized"])("checks %s before data access, even after an authorized load", async location => {
    await loadAdminAnalytics(period);
    const denied = new Error(location);
    dependencies.requireContentAdmin.mockRejectedValueOnce(denied);
    await expect(loadAdminAnalytics(period)).rejects.toBe(denied);
    expect(dependencies.query).toHaveBeenCalledTimes(1);
    expect(dependencies.traffic).toHaveBeenCalledTimes(1);
  });

  it("returns Neon aggregates when the traffic request is rate-limited", async () => {
    dependencies.traffic.mockResolvedValueOnce({ status: "unavailable", failure: "quota" });
    await expect(loadAdminAnalytics(period)).resolves.toMatchObject({
      neon: { report: { learning: { learners: 5 } } },
      traffic: { status: "unavailable", failure: "quota" },
    });
  });
});
