import type { MetadataRoute } from "next";
import {
  absoluteUrl,
  PUBLIC_STATIC_ROUTES,
  resolveSiteUrl,
} from "@/lib/seo/site-metadata";
import { getSitemapDynamicEntries } from "@/lib/seo/sitemap-service";

/** Sitemap saatlik yeniden üretilir (ISR); her istekte DB'ye gidilmez. */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = resolveSiteUrl();
  const now = new Date();
  const { items, neighbors } = await getSitemapDynamicEntries();

  return [
    ...PUBLIC_STATIC_ROUTES.map((route) => ({
      url: absoluteUrl(route.path, siteUrl),
      lastModified: now,
      changeFrequency: route.changeFrequency,
      priority: route.priority,
    })),
    ...items.map((entry) => ({
      url: absoluteUrl(entry.path, siteUrl),
      lastModified: entry.lastModified,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
    ...neighbors.map((entry) => ({
      url: absoluteUrl(entry.path, siteUrl),
      lastModified: entry.lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
  ];
}
