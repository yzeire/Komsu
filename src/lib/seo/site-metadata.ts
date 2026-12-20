import type { Metadata, MetadataRoute } from "next";

/**
 * KOMŞU — Merkezi SEO / OpenGraph / PWA yapılandırması (Faz 11).
 * Hem Server Components (generateMetadata) hem de `sitemap.ts`, `robots.ts`
 * ve `manifest.ts` dosyaları tek kaynaktan beslenir.
 */

export const SITE_NAME = "KOMŞU";
export const SITE_SHORT_NAME = "KOMŞU";
export const SITE_LOCALE = "tr_TR";
/** Tasarım sistemi token'larıyla birebir (`globals.css` → --primary / --background). */
export const SITE_THEME_COLOR_LIGHT = "#2d6a4f";
export const SITE_THEME_COLOR_DARK = "#121814";
export const SITE_BACKGROUND_COLOR = "#faf7f2";

export const SITE_DEFAULT_TITLE =
  "KOMŞU — Mahallendeki Eşyaları Paylaş, Dayanışmayı Büyüt";

export const SITE_DEFAULT_DESCRIPTION =
  "Yakın çevrendeki kullanılabilir eşyaları yapay zekâ desteğiyle keşfet, ödünç al veya komşularınla güvenle paylaş.";

export const SITE_KEYWORDS = [
  "komşu",
  "eşya paylaşımı",
  "ödünç alma",
  "mahalle dayanışması",
  "sürdürülebilirlik",
  "paylaşım ekonomisi",
  "yapay zekâ",
];

/** Meta description için Google'ın kestiği güvenli üst sınır. */
export const META_DESCRIPTION_MAX_LENGTH = 155;

/** Arama motorlarına kapatılan (kişisel / oturum gerektiren) yol önekleri. */
export const PRIVATE_ROUTE_PREFIXES = [
  "/api/",
  "/profil",
  "/onboarding",
  "/talepler",
  "/mesajlar",
  "/moderasyon",
  "/ilan/ekle",
  "/eposta-dogrulama",
  "/tasarim-sistemi",
] as const;

export interface StaticSitemapRoute {
  path: string;
  changeFrequency: NonNullable<
    MetadataRoute.Sitemap[number]["changeFrequency"]
  >;
  priority: number;
}

/** Herkese açık, indekslenebilir statik sayfalar. */
export const PUBLIC_STATIC_ROUTES: readonly StaticSitemapRoute[] = [
  { path: "/", changeFrequency: "daily", priority: 1 },
  { path: "/kesfet", changeFrequency: "hourly", priority: 0.9 },
  { path: "/ihtiyaclar", changeFrequency: "hourly", priority: 0.8 },
  { path: "/kayit", changeFrequency: "monthly", priority: 0.6 },
  { path: "/giris", changeFrequency: "monthly", priority: 0.4 },
  { path: "/kvkk", changeFrequency: "yearly", priority: 0.3 },
];

/**
 * `NEXT_PUBLIC_APP_URL` ortam değişkeninden kanonik site kökünü üretir.
 * Geçersiz değerlerde güvenli şekilde localhost'a düşer, sondaki `/` kaldırılır.
 */
export function resolveSiteUrl(
  rawUrl: string | undefined = process.env.NEXT_PUBLIC_APP_URL,
): URL {
  const fallback = "http://localhost:3000";
  try {
    const parsed = new URL(rawUrl && rawUrl.trim() ? rawUrl.trim() : fallback);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return new URL(fallback);
    }
    return new URL(parsed.origin);
  } catch {
    return new URL(fallback);
  }
}

/** Göreli bir yolu mutlak kanonik URL'ye çevirir. */
export function absoluteUrl(path: string, siteUrl: URL = resolveSiteUrl()): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return new URL(normalizedPath, siteUrl).toString();
}

/**
 * Kullanıcı içeriğini meta description için normalize eder:
 * boşlukları sadeleştirir, kontrol karakterlerini atar ve kelime sınırında
 * `…` ile keser.
 */
export function toMetaDescription(
  text: string | null | undefined,
  maxLength: number = META_DESCRIPTION_MAX_LENGTH,
): string {
  if (!text) {
    return SITE_DEFAULT_DESCRIPTION;
  }

  const normalized = text
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return SITE_DEFAULT_DESCRIPTION;
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  const sliced = normalized.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  const cut = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[\s,.;:!?-]+$/u, "")}…`;
}

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_ROUTE_PREFIXES.some((prefix) => {
    const bare = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
    return pathname === bare || pathname.startsWith(`${bare}/`);
  });
}

export const NOINDEX_ROBOTS: NonNullable<Metadata["robots"]> = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false },
};

export interface PageMetadataInput {
  title: string;
  description?: string | null;
  path: string;
  images?: Array<{ url: string; alt: string; width?: number; height?: number }>;
  noIndex?: boolean;
  type?: "website" | "article" | "profile";
}

/**
 * Sayfa bazlı kanonik URL, OpenGraph ve Twitter kartlarını üretir.
 * Görsel verilmezse kök `opengraph-image` dosya konvansiyonu devreye girer.
 */
export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const description = toMetaDescription(input.description);
  const canonical = input.path.startsWith("/") ? input.path : `/${input.path}`;
  const images = input.images?.filter((image) => Boolean(image.url));

  return {
    title: input.title,
    description,
    alternates: { canonical },
    openGraph: {
      type: input.type ?? "website",
      locale: SITE_LOCALE,
      siteName: SITE_NAME,
      title: input.title,
      description,
      url: canonical,
      ...(images && images.length > 0 ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description,
      ...(images && images.length > 0
        ? { images: images.map((image) => image.url) }
        : {}),
    },
    ...(input.noIndex ? { robots: NOINDEX_ROBOTS } : {}),
  };
}

/** Kök layout için site geneli varsayılan metadata. */
export function buildRootMetadata(siteUrl: URL = resolveSiteUrl()): Metadata {
  return {
    metadataBase: siteUrl,
    applicationName: SITE_NAME,
    title: {
      default: SITE_DEFAULT_TITLE,
      template: `%s | ${SITE_NAME}`,
    },
    description: SITE_DEFAULT_DESCRIPTION,
    keywords: SITE_KEYWORDS,
    authors: [{ name: "KOMŞU Topluluğu" }],
    creator: SITE_NAME,
    formatDetection: { telephone: false, email: false, address: false },
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      locale: SITE_LOCALE,
      siteName: SITE_NAME,
      title: SITE_DEFAULT_TITLE,
      description: SITE_DEFAULT_DESCRIPTION,
      url: "/",
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_DEFAULT_TITLE,
      description: SITE_DEFAULT_DESCRIPTION,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    appleWebApp: {
      capable: true,
      title: SITE_SHORT_NAME,
      statusBarStyle: "default",
    },
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      ],
      apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
    },
  };
}
