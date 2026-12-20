import type { MetadataRoute } from "next";
import {
  SITE_BACKGROUND_COLOR,
  SITE_DEFAULT_DESCRIPTION,
  SITE_DEFAULT_TITLE,
  SITE_SHORT_NAME,
  SITE_THEME_COLOR_LIGHT,
} from "@/lib/seo/site-metadata";

/**
 * PWA Web App Manifest — mobil ana ekrana ekleme (A2HS) ve
 * tam ekran "uygulama hissi" için (`/manifest.webmanifest`).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: SITE_DEFAULT_TITLE,
    short_name: SITE_SHORT_NAME,
    description: SITE_DEFAULT_DESCRIPTION,
    lang: "tr",
    dir: "ltr",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: SITE_BACKGROUND_COLOR,
    theme_color: SITE_THEME_COLOR_LIGHT,
    categories: ["lifestyle", "social", "utilities"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
    shortcuts: [
      {
        name: "Yakınımı Keşfet",
        short_name: "Keşfet",
        url: "/kesfet?source=pwa-shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Eşya Paylaş",
        short_name: "Paylaş",
        url: "/ilan/ekle?source=pwa-shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Mesajlarım",
        short_name: "Mesajlar",
        url: "/mesajlar?source=pwa-shortcut",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
