import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import { isAnalyticsSensitiveAuthPath } from "@/lib/analytics/filter";
import { addCalendarDays, type AnalyticsPeriod } from "./period";

const base = "https://api.vercel.com/v1/query/web-analytics/visits/";
const counts = z.object({ pageviews: z.number().int().nonnegative(), visitors: z.number().int().nonnegative() });
const range = z.object({ since: z.string(), until: z.string() });
const calendarDate = /^\d{4}-\d{2}-\d{2}$/;
type Group = "day" | "route" | "referrerHostname" | "deviceType";
type Counts = z.infer<typeof counts>;
type ObservedCounts = { [Key in keyof Counts]: number | null };
type TopRow = { label: string; pageviews: number };
type TrafficStatus = "disconnected" | "unavailable" | "partial" | "ready";
type Failure = "permissions" | "quota" | "timeout" | "response";

export type TrafficReport = {
  status: TrafficStatus;
  fetchedAt?: Date;
  failure?: Failure;
  requested?: { first: string; last: string };
  verifiedFrom?: string;
  verifiedThrough?: string;
  observed?: { first: string; last: string };
  total?: { pageviews: number | null; visitors: number | null };
  vocabularyViews?: number | null;
  daily?: Record<string, ObservedCounts>;
  top?: Partial<Record<Exclude<Group, "day">, TopRow[]>>;
};

const routes = new Set([
  "/", "/gym", "/problems", "/problems/[slug]", "/practice/random", "/vocabulary", "/gym/vocabulary",
  "/diagnostic", "/diagnostic/start", "/diagnostic/result", "/diagnostic/v2", "/contests", "/contests/[id]",
  "/contests/[id]/leaderboard", "/contests/[slug]/mock", "/wiki", "/wiki/[slug]", "/about", "/contact",
]);
const referrers = new Set([
  "google.com", "www.google.com", "google.com.vn", "www.google.com.vn", "bing.com", "www.bing.com",
  "duckduckgo.com", "facebook.com", "www.facebook.com", "m.facebook.com", "l.facebook.com", "lm.facebook.com",
  "zalo.me", "chat.zalo.me", "youtube.com", "www.youtube.com", "t.co", "reddit.com", "www.reddit.com",
  "instagram.com", "www.instagram.com", "linkedin.com", "www.linkedin.com", "englishphile.vn",
]);
const devices: Readonly<Record<string, string>> = { desktop: "Máy tính", mobile: "Điện thoại", tablet: "Máy tính bảng" };

function safeLabel(group: Exclude<Group, "day">, value: string | null) {
  if (value === "Others") return "Nhóm khác";
  if (group === "route") {
    if (isAnalyticsSensitiveAuthPath(value)) return null;
    return value && routes.has(value) ? value : "Tuyến còn lại";
  }
  if (group === "deviceType") return value && Object.hasOwn(devices, value) ? devices[value] : "Thiết bị khác";
  if (!value || value === "Direct") return "Trực tiếp / chưa rõ";
  const hostname = value.toLowerCase().replace(/\.$/, "");
  return referrers.has(hostname) ? hostname : "Nguồn khác";
}

function dateOnly(value: string): string | null {
  if (calendarDate.test(value)) {
    const date = new Date(value + "T00:00:00Z");
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
  }
  const match = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/.exec(value);
  return match ? dateOnly(match[1]) : null;
}

function verifiedInstant(value: string | undefined) {
  const clean = value?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(clean) || !dateOnly(clean.slice(0, 10))) return undefined;
  const parsed = new Date(clean);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : undefined;
}

function getConfig(env: Partial<NodeJS.ProcessEnv>) {
  // The hosted fixture dashboard only uses its separate Neon database.
  if (env.VERCEL_ENV === "preview") return null;
  const token = env.VERCEL_ANALYTICS_READ_TOKEN?.trim();
  const projectId = env.VERCEL_ANALYTICS_PROJECT_ID?.trim();
  const teamId = env.VERCEL_ANALYTICS_TEAM_ID?.trim();
  if (!token || !projectId || !/^prj_[a-zA-Z0-9]+$/.test(projectId) || (teamId && !/^team_[a-zA-Z0-9]+$/.test(teamId))) return null;
  const verifiedFrom = verifiedInstant(env.VERCEL_ANALYTICS_VERIFIED_FROM);
  const verifiedThrough = verifiedInstant(env.VERCEL_ANALYTICS_VERIFIED_THROUGH);
  const reportingDays = Number(env.VERCEL_ANALYTICS_REPORTING_DAYS);
  return { token, projectId, teamId, verifiedFrom, verifiedThrough,
    reportingDays: Number.isInteger(reportingDays) && reportingDays >= 1 && reportingDays <= 365 ? reportingDays : undefined,
  };
}

type Config = NonNullable<ReturnType<typeof getConfig>>;
type Result<T> = { data: T } | { failure: Failure };
type Window = NonNullable<TrafficReport["requested"]>;

function vercelWindow(period: AnalyticsPeriod, config: Config): Window {
  const today = period.asOf.toISOString().slice(0, 10);
  const lastUtcDay = addCalendarDays(today, -1);
  const last = period.lastDate < lastUtcDay ? period.lastDate : lastUtcDay;
  const earliestRetained = config.reportingDays ? addCalendarDays(today, -config.reportingDays) : period.startDate;
  return { first: earliestRetained > period.startDate ? earliestRetained : period.startDate, last };
}

async function read<T>(
  config: Config, window: Window, schema: z.ZodType<T>, fetcher: typeof fetch,
  options: { group?: Group; route?: string } = {},
): Promise<Result<T>> {
  const { group, route } = options;
  const url = new URL(group ? "aggregate" : "count", base);
  const filter = route ? `route eq '${route}'` : undefined;
  url.searchParams.set("projectId", config.projectId);
  // Vercel accepts inclusive dates and rounds to granularity. Use full UTC
  // calendar dates (including the last date) for both endpoints.
  url.searchParams.set("since", window.first);
  // Dimension aggregates default to hourly rounding, so use the final
  // millisecond; the day and count endpoints take the inclusive date.
  url.searchParams.set("until", group && group !== "day" ? window.last + "T23:59:59.999Z" : window.last);
  if (config.teamId) url.searchParams.set("teamId", config.teamId);
  if (group) {
    url.searchParams.set("by", group);
    url.searchParams.set("limit", group === "day" ? "90" : "6");
  }
  if (filter) url.searchParams.set("filter", filter);
  const signal = AbortSignal.timeout(4000);

  try {
    const response = await fetcher(url, {
      cache: "no-store", redirect: "error", signal, headers: { Authorization: `Bearer ${config.token}` },
    });
    if (response.status === 401 || response.status === 403) return { failure: "permissions" };
    if (response.status === 429) return { failure: "quota" };
    if (!response.ok) return { failure: "response" };
    const body = z.object({
      version: z.literal(1),
      query: range.extend({ groupBy: z.array(z.string()).optional(), filter: z.string().optional() }),
      data: schema,
    }).safeParse(await response.json());
    if (!body.success || dateOnly(body.data.query.since) !== window.first ||
      dateOnly(body.data.query.until) !== addCalendarDays(window.last, 1) ||
      (group && group !== "day" && !body.data.query.groupBy) ||
      (group && body.data.query.groupBy && (body.data.query.groupBy.length !== 1 || body.data.query.groupBy[0] !== group)) ||
      (route && body.data.query.filter !== filter)) return { failure: "response" };
    return { data: body.data.data };
  } catch {
    return { failure: signal.aborted ? "timeout" : "response" };
  }
}

async function fetchTraffic(period: AnalyticsPeriod, config: Config, fetcher: typeof fetch): Promise<TrafficReport> {
  const requested = vercelWindow(period, config);
  const { verifiedFrom, verifiedThrough } = config;
  const coverage = { requested, verifiedFrom, verifiedThrough };
  const covers = (first: string, last: string) => Boolean(
    verifiedFrom && verifiedThrough &&
      verifiedFrom <= first + "T00:00:00.000Z" && verifiedThrough >= addCalendarDays(last, 1) + "T00:00:00.000Z",
  );
  const metric = (value: number, covered: boolean) => value > 0 || covered ? value : null;
  if (requested.first > requested.last) return { status: "partial", ...coverage };

  const dailyPromise = read(config, requested, z.array(counts.extend({ timestamp: z.string() })).max(90), fetcher, { group: "day" });
  const totalsPromise = read(config, requested, counts, fetcher);
  const vocabularyPromise = read(config, requested, counts, fetcher, { route: "/vocabulary" });
  const topGroups = ["route", "referrerHostname", "deviceType"] as const;
  const dimension = z.string().max(1024).nullable().optional();
  const topRows = z.array(counts.extend({ route: dimension, referrerHostname: dimension, deviceType: dimension })).max(7);
  const topPromise = Promise.all(topGroups.map(group => read(config, requested, topRows, fetcher, { group })));
  const [series, totals, vocabulary, top] = await Promise.all([dailyPromise, totalsPromise, vocabularyPromise, topPromise]);

  const daily: Record<string, ObservedCounts> = {};
  const seen = new Set<string>();
  let malformedSeries = false;
  if ("data" in series) {
    for (const row of series.data) {
      const day = dateOnly(row.timestamp);
      if (!day || day < requested.first || day > requested.last || seen.has(day)) {
        malformedSeries = true;
        break;
      }
      seen.add(day);
      if (row.pageviews > 0 || row.visitors > 0 || covers(day, day)) {
        daily[day] = { pageviews: metric(row.pageviews, covers(day, day)), visitors: metric(row.visitors, covers(day, day)) };
      }
    }
  }

  const tables: NonNullable<TrafficReport["top"]> = {};
  topGroups.forEach((group, index) => {
    const result = top[index];
    if (!("data" in result)) return;
    const buckets = new Map<string, number>();
    for (const entry of result.data) {
      const label = safeLabel(group, entry[group] ?? null);
      if (label && entry.pageviews > 0) buckets.set(label, (buckets.get(label) ?? 0) + entry.pageviews);
    }
    tables[group] = Array.from(buckets, ([label, pageviews]) => ({ label, pageviews })).sort((a, b) => b.pageviews - a.pageviews);
  });

  const all = [series, totals, vocabulary, ...top];
  const fetchedAt = new Date();
  const failure = all.find(item => "failure" in item);
  if (all.every(item => "failure" in item)) {
    return { status: "unavailable", fetchedAt, ...coverage, failure: failure?.failure };
  }
  const covered = covers(requested.first, requested.last);
  const observedDays = malformedSeries ? [] : Object.keys(daily).sort();
  // Counts are independently validated; compare the additive metric only when
  // the aggregate returned every bucket for the same interval.
  const completeSeries = !malformedSeries && period.dates.filter(day => day >= requested.first && day <= requested.last).every(day => seen.has(day));
  const inconsistentCounts = "data" in totals && completeSeries &&
    Object.values(daily).reduce((sum, row) => sum + (row.pageviews ?? 0), 0) !== totals.data.pageviews;
  const fullPeriod = covered && requested.first === period.startDate && requested.last === period.lastDate;
  return {
    status: fullPeriod && !failure && completeSeries && !inconsistentCounts ? "ready" : "partial",
    fetchedAt, ...coverage, failure: failure?.failure ?? (malformedSeries || inconsistentCounts ? "response" : undefined),
    total: "data" in totals && !inconsistentCounts ? {
      pageviews: metric(totals.data.pageviews, covered), visitors: metric(totals.data.visitors, covered),
    } : undefined,
    vocabularyViews: "data" in vocabulary ? metric(vocabulary.data.pageviews, covered) : undefined,
    observed: observedDays.length ? { first: observedDays[0], last: observedDays[observedDays.length - 1] } : undefined,
    daily: "data" in series && !malformedSeries ? daily : undefined, top: tables,
  };
}

const cache = new Map<string, { expiresAt: number; value: Promise<TrafficReport> }>();

export function getVercelTraffic(period: AnalyticsPeriod, env: Partial<NodeJS.ProcessEnv> = process.env, fetcher = fetch): Promise<TrafficReport> {
  const config = getConfig(env);
  if (!config) return Promise.resolve({ status: "disconnected" });
  const { token, ...keyConfig } = config;
  const key = JSON.stringify([keyConfig, createHash("sha256").update(token).digest("base64url"), period.startDate, vercelWindow(period, config)]);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expiresAt > now) return hit.value;
  for (const [cachedKey, entry] of cache) if (entry.expiresAt <= now) cache.delete(cachedKey);
  if (cache.size >= 24) cache.delete(cache.keys().next().value!);
  const value = fetchTraffic(period, config, fetcher);
  cache.set(key, { expiresAt: now + 120_000, value });
  return value;
}
