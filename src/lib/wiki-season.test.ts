import { afterEach, describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { formatPracticeClock, secondsRemaining } from "@/components/problems/GymTimer";
import { christmasActive } from "@/lib/christmas";
import { wikiMetadata } from "@/lib/site-indexing";
import { getWikiArticles, normalizeWikiSearch } from "@/lib/wiki-content";

afterEach(() => vi.unstubAllEnvs());

describe("Public rollout", () => {
  it("checks both Vietnam time boundaries and keeps the override out of production", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("ENGLISHPHILE_CHRISTMAS_PREVIEW", "1");
    const on = Date.parse("2026-12-09T00:00:00+07:00");
    const off = Date.parse("2026-12-27T00:00:00+07:00");
    expect([on - 1, on, off - 1, off].map(christmasActive)).toEqual([false, true, true, false]);
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(christmasActive(off)).toBe(true);
  });

  it("lists only canonical public URLs in production", () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(robots().rules).toEqual({ userAgent: "*", disallow: "/" });
    expect(sitemap()).toEqual([]);
    vi.stubEnv("VERCEL_ENV", "production");
    const urls = sitemap().map(({ url }) => url);
    expect(robots().sitemap).toBe("https://englishphile.vn/sitemap.xml");
    for (const article of getWikiArticles()) {
      const path = "/wiki/" + article.slug;
      const metadata = wikiMetadata(path, article.seoTitle, article.description, "article");
      expect(metadata.alternates?.canonical).toBe("https://englishphile.vn" + path);
      expect(metadata.openGraph?.title).toBe(article.seoTitle + " | Englishphile");
      expect(urls).toContain(metadata.alternates?.canonical);
    }
    expect(urls.join(" ")).not.toMatch(/\/admin|\/problems|\?/);
    expect(normalizeWikiSearch("Cách viết Đề")).toBe("cach viet de");
  });
});

it("formats the deadline from an absolute clock without counting background ticks", () => {
  const end = 6_020_000;
  expect(formatPracticeClock(secondsRemaining(end, 2_419_800))).toBe("01:00:01");
  expect(formatPracticeClock(secondsRemaining(end, 5_999_500))).toBe("00:21");
  expect(formatPracticeClock(secondsRemaining(end, 6_100_000))).toBe("00:00");
});
