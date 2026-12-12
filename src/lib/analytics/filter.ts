import type { BeforeSendEvent } from "@vercel/analytics";

const PUBLIC_PATHS = new Set([
  "/", "/about", "/contact", "/contests", "/gym", "/gym/reading", "/gym/listening",
  "/gym/writing", "/gym/use-of-english", "/privacy", "/problems", "/status", "/terms",
  "/vocabulary", "/wiki",
]);

export function isAnalyticsSensitiveAuthPath(path: string | null) {
  return path !== null && /^\/auth\/(?:verify-email|reset-password|forgot-password)(?:\/|$)/i.test(path);
}

function analyticsPath(path: string): string | null {
  const normalized = path.replace(/\/$/, "") || "/";
  if (PUBLIC_PATHS.has(normalized)) return normalized;
  if (/^\/wiki\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) return "/wiki";
  return null;
}

export function isAnalyticsExcludedPath(pathname: string | null | undefined): boolean {
  return !pathname || !analyticsPath(pathname);
}

/** Send only approved public paths, without search, fragment or user-specific segments. */
export function filterAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const base = "https://englishphile.invalid";
    const parsed = new URL(event.url, base);
    const path = analyticsPath(parsed.pathname);
    if (!path || !["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    return { ...event, url: parsed.origin === base ? path : parsed.origin + path };
  } catch {
    return null;
  }
}
