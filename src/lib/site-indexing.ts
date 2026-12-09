import type { Metadata } from "next";

export const siteOrigin = "https://englishphile.vn";

export function isIndexableDeployment() {
  return process.env.VERCEL_ENV === "production";
}

export function wikiMetadata(path: string, title: string, description: string, type: "article" | "website"): Metadata {
  const url = siteOrigin + path;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { type, title: title + " | Englishphile", description, url, siteName: "Englishphile", locale: "vi_VN" },
  };
}
