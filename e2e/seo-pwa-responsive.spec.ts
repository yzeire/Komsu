import { expect, test } from "@playwright/test";

const PUBLIC_PAGES = [
  { path: "/", expectHeading: /KOMŞU|Mahallendeki/i },
  { path: "/kesfet", expectHeading: /Yakın Çevrendeki|Paylaşım|Keşfet/i },
  { path: "/ihtiyaclar", expectHeading: /İhtiyaç/i },
  { path: "/kvkk", expectHeading: /KVKK/i },
  { path: "/cevrimdisi", expectHeading: /Çevrimdışı/i },
];

test.describe("Faz 11 — SEO, PWA, Erişilebilirlik ve Responsive Doğrulama", () => {
  test("robots.txt, sitemap.xml, manifest.webmanifest ve OpenGraph görseli sağlıklı servis edilir", async ({
    request,
  }) => {
    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain("Disallow: /profil");
    expect(robotsText).toContain("Disallow: /api/");
    expect(robotsText).toContain("Sitemap:");

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).toContain("<urlset");
    expect(sitemapXml).toContain("/kesfet");
    expect(sitemapXml).toContain("/ilan/");
    expect(sitemapXml).toContain("/komsu/");

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as {
      display: string;
      short_name: string;
      lang: string;
      icons: Array<{ sizes: string; purpose?: string }>;
      shortcuts: unknown[];
    };
    expect(manifestJson.display).toBe("standalone");
    expect(manifestJson.short_name).toBe("KOMŞU");
    expect(manifestJson.lang).toBe("tr");
    expect(manifestJson.icons.some((i) => i.sizes === "192x192")).toBe(true);
    expect(manifestJson.icons.some((i) => i.sizes === "512x512")).toBe(true);
    expect(manifestJson.icons.some((i) => i.purpose === "maskable")).toBe(true);
    expect(manifestJson.shortcuts.length).toBeGreaterThanOrEqual(3);

    const ogRes = await request.get("/opengraph-image");
    expect(ogRes.status()).toBe(200);
    expect(ogRes.headers()["content-type"]).toContain("image/png");

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()["content-type"]).toContain("javascript");
  });

  test("ana sayfa ve herkese açık sayfalarda SEO metadata, erişilebilirlik ve CLS < 0.1 doğrulanır", async ({
    page,
  }) => {
    for (const item of PUBLIC_PAGES) {
      await page.goto(item.path, { waitUntil: "domcontentloaded" });

      const htmlLang = await page.locator("html").getAttribute("lang");
      expect(htmlLang).toBe("tr");

      const title = await page.title();
      expect(title.length).toBeGreaterThan(5);

      const description = await page
        .locator('meta[name="description"]')
        .getAttribute("content");
      expect(description && description.length).toBeGreaterThan(20);

      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.locator("h1").first()).toHaveText(item.expectHeading);

      // Skip-to-content erişilebilirlik bağlantısı mevcut olmalı
      await expect(page.locator('a[href="#main-content"]')).toBeAttached();
    }

    // Ana sayfada OpenGraph + manifest etiketleri ve düşük CLS kontrolü
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator('meta[property="og:title"]')).toBeAttached();
    await expect(page.locator('link[rel="manifest"]')).toBeAttached();

    const cls = await page.evaluate(() => {
      const entries = performance.getEntriesByType(
        "layout-shift",
      ) as Array<PerformanceEntry & { value: number; hadRecentInput: boolean }>;
      return entries
        .filter((e) => !e.hadRecentInput)
        .reduce((sum, e) => sum + e.value, 0);
    });
    expect(cls).toBeLessThan(0.1);
  });

  for (const viewport of [
    { name: "360px mobil", width: 360, height: 800 },
    { name: "768px tablet", width: 768, height: 1024 },
    { name: "1440px masaüstü", width: 1440, height: 900 },
  ]) {
    test(`responsive taşma/kayma yok: ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      });

      for (const route of ["/", "/kesfet", "/ihtiyaclar", "/giris", "/kayit"]) {
        await page.goto(route, { waitUntil: "domcontentloaded" });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(
          overflow,
          `${route} sayfasında ${viewport.name} ekranında yatay taşma tespit edildi`,
        ).toBeLessThanOrEqual(2);
      }
    });
  }
});
