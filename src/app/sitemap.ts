import type { MetadataRoute } from "next";
import { isIndexableDeployment, siteOrigin } from "@/lib/site-indexing";
import { getWikiArticles } from "@/lib/wiki-content";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!isIndexableDeployment()) return [];
  return [
    ...["/", "/about", "/wiki", "/privacy", "/terms", "/contact"].map((path) => ({ url: siteOrigin + path })),
    ...getWikiArticles().map((article) => ({
      url: siteOrigin + "/wiki/" + article.slug,
      ...((article.updatedAt ?? article.publishedAt) ? { lastModified: article.updatedAt ?? article.publishedAt } : {}),
    })),
  ];
}
