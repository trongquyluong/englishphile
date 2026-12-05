import type { BeforeSendEvent } from "@vercel/analytics";

const EXCLUDED_AUTH_PATH_PREFIXES = [
  "/auth/verify-email",
  "/auth/reset-password",
  "/auth/forgot-password",
] as const;

const SENSITIVE_QUERY_KEYS = [
  "token",
  "email",
  "password",
  "code",
  "reset",
  "verify",
] as const;

export function isAnalyticsExcludedPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const normalized = pathname.toLowerCase();
  return EXCLUDED_AUTH_PATH_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

/**
 * Strip fragments and sensitive query parameters from Vercel Web Analytics
 * events, and drop all events originating from verification/reset auth routes.
 */
export function filterAnalyticsEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const parsed = new URL(event.url, "https://englishphile.invalid");
    if (isAnalyticsExcludedPath(parsed.pathname)) {
      return null;
    }

    parsed.hash = "";
    for (const key of [...parsed.searchParams.keys()]) {
      const lower = key.toLowerCase();
      if (SENSITIVE_QUERY_KEYS.some((sensitive) => lower === sensitive || lower.includes(sensitive))) {
        parsed.searchParams.delete(key);
      }
    }

    const sanitizedUrl =
      event.url.startsWith("http://") || event.url.startsWith("https://")
        ? parsed.toString()
        : `${parsed.pathname}${parsed.search}`;

    return {
      ...event,
      url: sanitizedUrl,
    };
  } catch {
    return null;
  }
}
