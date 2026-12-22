import type { CatalogParams } from "@/lib/gym/catalog";
import { hasFilters, publicMetadata } from "@/lib/site-indexing";

export function gymCatalogMetadata(path: string, title: string, description: string, params: CatalogParams) {
  return publicMetadata(path, title, description, {
    filtered: hasFilters(params, ["level", "format", "difficulty", "status", "topic", "genre", "page", "q", "random"]),
  });
}
