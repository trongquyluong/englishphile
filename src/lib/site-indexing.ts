import type { Metadata } from "next";

export const siteOrigin = "https://englishphile.vn";
export const privateRobots = { index: false, follow: false } as const;

export function isIndexableDeployment() {
  return process.env.VERCEL_ENV === "production";
}

const shareCards = {
  wiki: { path: "/images/share/wiki.jpg", alt: "Wiki Englishphile" },
  contests: { path: "/images/share/contests.jpg", alt: "Contests Englishphile" },
} as const;

export function publicMetadata(
  path: string,
  title: string,
  description: string,
  { type = "website", filtered = false, shareCard }: {
    type?: "article" | "website";
    filtered?: boolean;
    shareCard?: keyof typeof shareCards;
  } = {},
): Metadata {
  const url = siteOrigin + path;
  const card = shareCard ? shareCards[shareCard] : undefined;
  const images = card ? [{ url: siteOrigin + card.path, width: 1200, height: 630, alt: card.alt }] : undefined;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type, title: title + " | Englishphile", description, url, siteName: "Englishphile", locale: "vi_VN", images },
    ...(images ? { twitter: { card: "summary_large_image", title, description, images } } : {}),
    robots: isIndexableDeployment() ? { index: !filtered, follow: true } : privateRobots,
  };
}

export function hasFilters(params: Record<string, string | string[] | undefined>, keys: readonly string[]) {
  return keys.some(key => params[key] !== undefined);
}
