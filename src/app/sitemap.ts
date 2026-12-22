import type { MetadataRoute } from "next";
import { isIndexableDeployment, siteOrigin } from "@/lib/site-indexing";
import { contestLevelHref } from "@/lib/contest-education";
import { isListeningLearnerEnabled } from "@/lib/listening-learner-access";
import { getWikiArticles } from "@/lib/wiki-content";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!isIndexableDeployment()) return [];
  const publicPages = [
    "/", "/about", "/wiki", "/privacy", "/terms", "/contact", "/vocabulary",
    "/gym", "/gym/reading", "/gym/writing", "/gym/use-of-english",
    ...(isListeningLearnerEnabled() ? ["/gym/listening"] : []),
    "/contests", contestLevelHref("thcs", "all"), contestLevelHref("thpt", "all"),
  ];
  return [
    ...publicPages.map(path => ({ url: siteOrigin + path })),
    ...getWikiArticles().map((article) => ({
      url: siteOrigin + "/wiki/" + article.slug,
      ...((article.updatedAt ?? article.publishedAt) ? { lastModified: article.updatedAt ?? article.publishedAt } : {}),
    })),
  ];
}
