import { describe, expect, it, vi } from "vitest";
import { addCalendarDays, getAnalyticsPeriod } from "./period";
import { getVercelTraffic } from "./vercel";

vi.mock("server-only", () => ({}));

const period = getAnalyticsPeriod("7", new Date("2026-12-08T08:00:00Z"));
const baseEnv = {
  VERCEL_ANALYTICS_READ_TOKEN: "fixture-private-token",
  VERCEL_ANALYTICS_PROJECT_ID: "prj_Fixture",
  VERCEL_ANALYTICS_TEAM_ID: "team_Fixture",
  VERCEL_ANALYTICS_VERIFIED_FROM: "2026-11-01T00:00:00Z",
  VERCEL_ANALYTICS_VERIFIED_THROUGH: "2026-12-08T00:00:00Z",
};
let nextProject = 0;
const config = () => ({ ...baseEnv, VERCEL_ANALYTICS_PROJECT_ID: "prj_Fixture" + nextProject++ });
type Reply = { version: number; query: Record<string, unknown>; data: unknown };

function mockVercel(transform: (reply: Reply, url: URL) => Reply = reply => reply) {
  return vi.fn<typeof fetch>(async (input) => {
    const url = new URL(String(input));
    const since = url.searchParams.get("since")!;
    const last = url.searchParams.get("until")!.slice(0, 10);
    const group = url.searchParams.get("by");
    const filter = url.searchParams.get("filter");
    const query = { since: since + "T00:00:00Z", until: addCalendarDays(last, 1) + "T00:00:00Z",
      ...(group && group !== "day" ? { groupBy: [group] } : {}), ...(filter ? { filter } : {}) };
    const daily = period.dates.filter(day => day >= since && day <= last).map((day, i) => ({
      timestamp: day + "T00:00:00Z", pageviews: i === 0 ? 9 : 0, visitors: i === 0 ? 7 : 0,
    }));
    const top: Record<string, unknown> = {
      route: [
        { route: "/problems/[slug]", pageviews: 3, visitors: 3 },
        { route: "/problems/fixture-private-id", pageviews: 2, visitors: 1 },
        { route: "/auth/reset-password", pageviews: 1, visitors: 1 },
        { route: "Others", pageviews: 1, visitors: 1 },
      ],
      referrerHostname: [
        { referrerHostname: "www.google.com", pageviews: 1, visitors: 1 },
        { referrerHostname: "https://private.example/credential?q=private", pageviews: 1, visitors: 1 },
        { referrerHostname: "127.0.0.1", pageviews: 1, visitors: 1 },
      ],
      deviceType: [{ deviceType: "mobile", pageviews: 3, visitors: 3 }],
    };
    const data = group === "day" ? daily : group ? top[group] : filter ? { pageviews: 0, visitors: 0 } : { pageviews: 9, visitors: 5 };
    return Response.json(transform({ version: 1, query, data }, url));
  });
}

describe("Vercel visits reporting", () => {
  it("validates and caches the projected result; uses independent period visitors and safe labels", async () => {
    const fetcher = mockVercel();
    const env = config();
    const report = await getVercelTraffic(period, env, fetcher);
    expect(await getVercelTraffic(period, env, fetcher)).toBe(report);
    expect(fetcher).toHaveBeenCalledTimes(6);
    expect(report.status).toBe("ready");
    expect(report.total).toEqual({ pageviews: 9, visitors: 5 });
    expect(report.daily?.["2026-12-01"]).toEqual({ pageviews: 9, visitors: 7 });
    expect(report.daily?.["2026-12-02"]).toEqual({ pageviews: 0, visitors: 0 });
    expect(report.vocabularyViews).toBe(0);
    expect(report.top?.route?.map(row => row.label)).toEqual(["/problems/[slug]", "Tuyến còn lại", "Nhóm khác"]);
    expect(report.top?.referrerHostname).toContainEqual({ label: "Nguồn khác", pageviews: 2 });
    expect(JSON.stringify(report)).not.toMatch(/fixture-private|127\.0\.0\.1|reset-password|credential/);
    const urls = fetcher.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.every(url => url.searchParams.get("teamId") === "team_Fixture")).toBe(true);
    expect(urls.find(url => url.searchParams.get("by") === "route")?.searchParams.get("until")).toBe("2026-12-07T23:59:59.999Z");
  });

  it("does not call the provider for missing config or for a hosted Preview", async () => {
    const fetcher = mockVercel();
    expect(await getVercelTraffic(period, {}, fetcher)).toEqual({ status: "disconnected" });
    expect(await getVercelTraffic(period, { ...config(), VERCEL_ENV: "preview" }, fetcher)).toEqual({ status: "disconnected" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([[401, "permissions"], [403, "permissions"], [429, "quota"]] as const)(
    "keeps %s independent of Neon and never returns response text", async (status, failure) => {
      const fetcher = vi.fn<typeof fetch>(async () => new Response("private response body", { status }));
      const report = await getVercelTraffic(period, config(), fetcher);
      expect(report).toMatchObject({ status: "unavailable", failure });
      expect(JSON.stringify(report)).not.toContain("private response body");
    },
  );

  it("applies the request timeout", async () => {
    vi.spyOn(AbortSignal, "timeout").mockImplementationOnce(() => AbortSignal.abort()).mockImplementationOnce(() => AbortSignal.abort())
      .mockImplementationOnce(() => AbortSignal.abort()).mockImplementationOnce(() => AbortSignal.abort())
      .mockImplementationOnce(() => AbortSignal.abort()).mockImplementationOnce(() => AbortSignal.abort());
    try {
      const fetcher = vi.fn<typeof fetch>(async (_input, options) => {
        if (options?.signal?.aborted) throw new Error("sensitive internal error");
        return new Response();
      });
      expect(await getVercelTraffic(period, config(), fetcher)).toMatchObject({ status: "unavailable", failure: "timeout" });
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("shows partial data for malformed responses and rejects inconsistent count windows", async () => {
    const wrongSchema = mockVercel((reply, url) => url.pathname.endsWith("/count") ? { ...reply, data: { pageviews: -1 } } : reply);
    const wrongWindow = mockVercel((reply, url) => url.pathname.endsWith("/count") ? { ...reply, query: { ...reply.query, until: "2099-01-01" } } : reply);
    for (const fetcher of [wrongSchema, wrongWindow]) {
      const report = await getVercelTraffic(period, config(), fetcher);
      expect(report).toMatchObject({ status: "partial", failure: "response" });
      expect(report.total).toBeUndefined();
      expect(report.daily?.["2026-12-01"]?.pageviews).toBe(9);
    }
  });

  it("caps a 90-day request, exposes its measured interval and keeps uncovered zeros blank", async () => {
    const long = getAnalyticsPeriod("90", period.asOf);
    const report = await getVercelTraffic(long, {
      ...config(), VERCEL_ANALYTICS_REPORTING_DAYS: "28",
      VERCEL_ANALYTICS_VERIFIED_FROM: undefined, VERCEL_ANALYTICS_VERIFIED_THROUGH: undefined,
    }, mockVercel());
    expect(report).toMatchObject({
      status: "partial", requested: { first: "2026-11-10", last: "2026-12-07" },
      observed: { first: "2026-12-01", last: "2026-12-01" }, vocabularyViews: null,
    });
    expect(report.daily?.["2026-12-02"]).toBeUndefined();
  });

  it("splits the end date across Vietnam midnight and UTC midnight", async () => {
    const midnight = getAnalyticsPeriod("7", new Date("2026-12-07T17:00:00Z"));
    expect(midnight.lastDate).toBe("2026-12-07");
    expect(getAnalyticsPeriod("7", new Date("2026-12-07T16:59:59Z")).lastDate).toBe("2026-12-06");
    const report = await getVercelTraffic(midnight, config(), mockVercel());
    expect(report).toMatchObject({ status: "partial", requested: { first: "2026-12-01", last: "2026-12-06" } });
  });

  it("shows a provider-reported zero only inside the verified coverage", async () => {
    const fetcher = mockVercel(reply => ({
      ...reply,
      data: Array.isArray(reply.data) ? reply.data.map(row => ({ ...row, pageviews: 0, visitors: 0 })) : { pageviews: 0, visitors: 0 },
    }));
    const full = await getVercelTraffic(period, config(), fetcher);
    expect(full).toMatchObject({ status: "ready", total: { pageviews: 0, visitors: 0 } });
    const unknown = await getVercelTraffic(period, { ...config(), VERCEL_ANALYTICS_VERIFIED_THROUGH: undefined }, fetcher);
    expect(unknown).toMatchObject({ status: "partial", total: { pageviews: null, visitors: null } });
    expect(unknown.daily).toEqual({});
  });
});
