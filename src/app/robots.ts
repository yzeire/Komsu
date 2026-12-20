import type { MetadataRoute } from "next";
import {
  absoluteUrl,
  PRIVATE_ROUTE_PREFIXES,
  resolveSiteUrl,
} from "@/lib/seo/site-metadata";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = resolveSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [...PRIVATE_ROUTE_PREFIXES],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml", siteUrl),
    host: siteUrl.origin,
  };
}
