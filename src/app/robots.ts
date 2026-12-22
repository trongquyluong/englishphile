import type { MetadataRoute } from "next";
import { isIndexableDeployment, siteOrigin } from "@/lib/site-indexing";

export default function robots(): MetadataRoute.Robots {
  if (!isIndexableDeployment()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: siteOrigin + "/sitemap.xml",
  };
}
