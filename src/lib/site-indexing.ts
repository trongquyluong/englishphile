import type { Metadata } from "next";

export const siteOrigin = "https://englishphile.vn";
export const privateRobots = { index: false, follow: false } as const;

export function isIndexableDeployment() {
  return process.env.VERCEL_ENV === "production";
}

export function publicMetadata(
  path: string,
  title: string,
  description: string,
  { type = "website", filtered = false }: { type?: "article" | "website"; filtered?: boolean } = {},
): Metadata {
  const url = siteOrigin + path;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type, title: title + " | Englishphile", description, url, siteName: "Englishphile", locale: "vi_VN" },
    robots: isIndexableDeployment() ? { index: !filtered, follow: true } : privateRobots,
  };
}

export function hasFilters(params: Record<string, string | string[] | undefined>, keys: readonly string[]) {
  return keys.some(key => params[key] !== undefined);
}
