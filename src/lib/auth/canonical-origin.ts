type CanonicalOriginEnv = {
  AUTH_CANONICAL_ORIGIN?: string;
  NEXT_PUBLIC_APP_URL?: string;
  VERCEL?: string;
  VERCEL_ENV?: string;
  VERCEL_BRANCH_URL?: string;
  VERCEL_URL?: string;
  NODE_ENV?: string;
};

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function previewPlatformOrigin(environment: CanonicalOriginEnv): string {
  if (environment.VERCEL_ENV !== "preview") return "";
  const host = environment.VERCEL_BRANCH_URL?.trim() || environment.VERCEL_URL?.trim() || "";
  if (!host) return "";
  return host.startsWith("https://") || host.startsWith("http://") ? host : `https://${host}`;
}

/**
 * Resolve the canonical server-side origin for auth email links.
 * Never derives origin from request Host, X-Forwarded-Host, or Origin headers.
 *
 * - Production requires explicit HTTPS AUTH_CANONICAL_ORIGIN or NEXT_PUBLIC_APP_URL.
 * - Preview may fall back to Vercel's platform-injected VERCEL_BRANCH_URL / VERCEL_URL.
 */
export function resolveCanonicalOrigin(environment: CanonicalOriginEnv = process.env): string {
  const raw =
    environment.AUTH_CANONICAL_ORIGIN?.trim() ||
    environment.NEXT_PUBLIC_APP_URL?.trim() ||
    previewPlatformOrigin(environment);

  const isVercelDeployment = environment.VERCEL === "1" || environment.VERCEL_ENV === "production" || environment.VERCEL_ENV === "preview";
  const isProduction = environment.NODE_ENV === "production";

  if (!raw) {
    if (isProduction || isVercelDeployment) {
      throw new Error("Canonical application origin is not configured.");
    }
    return "http://localhost:3000";
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("Canonical application origin is invalid.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Canonical application origin must use http or https.");
  }

  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Canonical application origin must not contain credentials, query, or hash.");
  }

  if (parsed.pathname !== "/" && parsed.pathname !== "") {
    throw new Error("Canonical application origin must not include a path.");
  }

  const host = parsed.hostname.toLowerCase();
  const isLoopback = LOOPBACK_HOSTS.has(host);

  if (isVercelDeployment) {
    if (parsed.protocol !== "https:" || isLoopback) {
      throw new Error("Production canonical origin must be a public HTTPS origin.");
    }
  } else if (isProduction && !isLoopback && parsed.protocol !== "https:") {
    throw new Error("Non-loopback production canonical origin must use HTTPS.");
  }

  return parsed.origin;
}

export function buildAuthActionLink(
  path: "/auth/verify-email" | "/auth/reset-password",
  rawToken: string,
  environment: CanonicalOriginEnv = process.env,
): string {
  const origin = resolveCanonicalOrigin(environment);
  // Put the bearer token strictly in the URL fragment so it is never sent in
  // HTTP GET requests, server logs, or Referer headers.
  return `${origin}${path}#token=${encodeURIComponent(rawToken)}`;
}
