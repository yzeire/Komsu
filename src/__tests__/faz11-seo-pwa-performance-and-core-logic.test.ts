import { beforeEach, describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  getLocalDevState,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import {
  canTransitionBorrowRequest,
  getAvailableActionsForRole,
  getTimelineStepIndex,
  isTerminalBorrowStatus,
} from "@/lib/borrow/state-machine";
import {
  calculateBorrowDays,
  doDateRangesOverlap,
  formatTurkishDateShort,
  toIsoDateKey,
} from "@/lib/borrow/calendar-utils";
import {
  generateSixDigitCode,
  getActiveCodePhase,
  hashOneTimeCode,
  verifyOneTimeCode,
} from "@/lib/borrow/handover-code";
import {
  buildContentSecurityPolicy,
  getSecurityHeaders,
} from "@/lib/security/headers";
import {
  absoluteUrl,
  buildPageMetadata,
  buildRootMetadata,
  isPrivatePath,
  META_DESCRIPTION_MAX_LENGTH,
  NOINDEX_ROBOTS,
  PRIVATE_ROUTE_PREFIXES,
  PUBLIC_STATIC_ROUTES,
  resolveSiteUrl,
  SITE_NAME,
  toMetaDescription,
} from "@/lib/seo/site-metadata";
import {
  buildEntriesFromRows,
  getSitemapDynamicEntries,
  INDEXABLE_ITEM_STATUSES,
} from "@/lib/seo/sitemap-service";
import {
  createBorrowRequestSchema,
  createItemSchema,
  createNeedRequestSchema,
  createReportSchema,
  createReviewSchema,
  moderateReportUpdateSchema,
  submitReportActionSchema,
} from "@/lib/validations";

describe("Faz 11 — SEO Metadata, Sitemap, Robots ve PWA Manifest", () => {
  beforeEach(() => {
    resetLocalDevStateForTest();
  });

  it("resolveSiteUrl geçerli/geçersiz ortam değişkenlerini güvenli normalize eder", () => {
    expect(resolveSiteUrl("https://komsu.app/alt-yol").origin).toBe(
      "https://komsu.app",
    );
    expect(resolveSiteUrl("http://localhost:3000").origin).toBe(
      "http://localhost:3000",
    );
    expect(resolveSiteUrl("javascript:alert(1)").origin).toBe(
      "http://localhost:3000",
    );
    expect(resolveSiteUrl("not-a-url").origin).toBe("http://localhost:3000");
    expect(resolveSiteUrl("").origin).toBe("http://localhost:3000");
  });

  it("absoluteUrl göreli yolları kanonik mutlak URL'ye dönüştürür", () => {
    const base = new URL("https://komsu.app");
    expect(absoluteUrl("/kesfet", base)).toBe("https://komsu.app/kesfet");
    expect(absoluteUrl("ilan/123", base)).toBe("https://komsu.app/ilan/123");
  });

  it("toMetaDescription kontrol karakterlerini temizler ve 155 karakter sınırında keser", () => {
    expect(toMetaDescription(null).length).toBeGreaterThan(20);
    expect(toMetaDescription("   \n\t  ").length).toBeGreaterThan(20);
    expect(toMetaDescription("Kısa açıklama\u0000\u001F testi")).toBe(
      "Kısa açıklama testi",
    );

    const longText =
      "Kadıköy Moda mahallesinde temiz kullanılmış darbeli matkap ve uç seti. " +
      "Hafta sonu ev tamirat işleriniz için komşularla ücretsiz paylaşım kapsamında ödünç alabilirsiniz. " +
      "Teslim sırasında uç kutusu eksiksiz kontrol edilir.";
    const trimmed = toMetaDescription(longText);
    expect(trimmed.length).toBeLessThanOrEqual(META_DESCRIPTION_MAX_LENGTH);
    expect(trimmed.endsWith("…")).toBe(true);
  });

  it("isPrivatePath oturum gerektiren rotaları doğru sınıflandırır", () => {
    expect(isPrivatePath("/profil")).toBe(true);
    expect(isPrivatePath("/profil/kvkk")).toBe(true);
    expect(isPrivatePath("/api/discovery/items")).toBe(true);
    expect(isPrivatePath("/mesajlar/abc")).toBe(true);
    expect(isPrivatePath("/moderasyon")).toBe(true);
    expect(isPrivatePath("/kesfet")).toBe(false);
    expect(isPrivatePath("/ilan/123")).toBe(false);
    expect(isPrivatePath("/")).toBe(false);
  });

  it("buildPageMetadata ve buildRootMetadata OpenGraph, Twitter ve robots alanlarını eksiksiz üretir", () => {
    const rootMeta = buildRootMetadata(new URL("https://komsu.app"));
    expect(rootMeta.applicationName).toBe(SITE_NAME);
    expect(rootMeta.metadataBase?.origin).toBe("https://komsu.app");
    expect(rootMeta.openGraph?.siteName).toBe(SITE_NAME);
    expect(rootMeta.appleWebApp).toMatchObject({ capable: true });

    const pageMeta = buildPageMetadata({
      title: "Darbeli Matkap • Moda",
      description: "Temiz kullanılmış darbeli matkap",
      path: "/ilan/11111111-1111-4111-8111-111111111111",
      type: "article",
      images: [
        {
          url: "https://komsu.app/og.png",
          alt: "Darbeli Matkap",
          width: 1200,
          height: 630,
        },
      ],
    });
    expect(pageMeta.alternates?.canonical).toBe(
      "/ilan/11111111-1111-4111-8111-111111111111",
    );
    expect(pageMeta.openGraph?.title).toBe("Darbeli Matkap • Moda");
    expect(pageMeta.twitter).toMatchObject({ card: "summary_large_image" });
    expect(pageMeta.robots).toBeUndefined();

    const privateMeta = buildPageMetadata({
      title: "Duraklatılmış İlan",
      path: "ilan/paused",
      noIndex: true,
    });
    expect(privateMeta.robots).toEqual(NOINDEX_ROBOTS);
    expect(privateMeta.alternates?.canonical).toBe("/ilan/paused");
  });

  it("robots() tüm özel yolları disallow eder ve sitemap adresini bildirir", () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
    expect(rules[0]?.userAgent).toBe("*");
    expect(rules[0]?.allow).toBe("/");
    for (const prefix of PRIVATE_ROUTE_PREFIXES) {
      expect(rules[0]?.disallow).toContain(prefix);
    }
    expect(result.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it("sitemap() statik + herkese açık ilanları listeler, PAUSED ve ARCHIVED ilanları hariç tutar", async () => {
    const state = getLocalDevState();
    const firstItem = [...state.items.values()][0]!;
    state.items.set("99999999-9999-4999-8999-999999999991", {
      ...firstItem,
      id: "99999999-9999-4999-8999-999999999991",
      status: "PAUSED",
    });
    state.items.set("99999999-9999-4999-8999-999999999992", {
      ...firstItem,
      id: "99999999-9999-4999-8999-999999999992",
      status: "ARCHIVED",
    });

    const entries = await sitemap();
    const urls = entries.map((e) => e.url);

    for (const staticRoute of PUBLIC_STATIC_ROUTES) {
      expect(urls.some((u) => u.endsWith(staticRoute.path))).toBe(true);
    }
    expect(urls.some((u) => u.includes("/ilan/"))).toBe(true);
    expect(urls.some((u) => u.includes("/komsu/"))).toBe(true);
    expect(
      urls.some((u) => u.includes("99999999-9999-4999-8999-999999999991")),
    ).toBe(false);
    expect(
      urls.some((u) => u.includes("99999999-9999-4999-8999-999999999992")),
    ).toBe(false);

    const zeroLimit = await getSitemapDynamicEntries(0);
    expect(zeroLimit).toEqual({ items: [], neighbors: [] });
  });

  it("buildEntriesFromRows aynı komşunun en güncel tarihini tekilleştirir", () => {
    const d1 = new Date("2026-12-01T10:00:00Z");
    const d2 = new Date("2026-12-10T10:00:00Z");
    const result = buildEntriesFromRows([
      { id: "item-1", ownerId: "user-1", updatedAt: d1 },
      { id: "item-2", ownerId: "user-1", updatedAt: d2 },
    ]);
    expect(result.items).toHaveLength(2);
    expect(result.neighbors).toHaveLength(1);
    expect(result.neighbors[0]?.lastModified).toEqual(d2);
    expect(INDEXABLE_ITEM_STATUSES).toEqual([
      "AVAILABLE",
      "RESERVED",
      "BORROWED",
    ]);
  });

  it("manifest() PWA kurulumu için gerekli tüm alanları ve kısayolları içerir", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.lang).toBe("tr");
    expect(m.short_name).toBe(SITE_NAME);
    expect(m.start_url).toBe("/?source=pwa");
    expect(m.icons?.some((i) => i.sizes === "192x192")).toBe(true);
    expect(m.icons?.some((i) => i.sizes === "512x512")).toBe(true);
    expect(m.icons?.some((i) => i.purpose === "maskable")).toBe(true);
    expect(m.shortcuts?.length).toBeGreaterThanOrEqual(3);
  });
});

describe("Faz 11 — Kritik İş Mantığı Kapsama Doğrulamaları", () => {
  it("durum makinesi geçerli ve geçersiz geçişleri kesin olarak ayırır", () => {
    expect(
      canTransitionBorrowRequest("PENDING", "APPROVED", "LENDER").allowed,
    ).toBe(true);
    expect(
      canTransitionBorrowRequest("PENDING", "RETURNED", "BORROWER").allowed,
    ).toBe(false);
    expect(
      canTransitionBorrowRequest("APPROVED", "HANDED_OVER", "BORROWER").allowed,
    ).toBe(true);
    expect(
      canTransitionBorrowRequest("HANDED_OVER", "RETURNED", "LENDER").allowed,
    ).toBe(true);
    expect(isTerminalBorrowStatus("RETURNED")).toBe(true);
    expect(isTerminalBorrowStatus("PENDING")).toBe(false);
    expect(getAvailableActionsForRole("RETURNED", "LENDER")).toEqual([]);
    expect(getTimelineStepIndex("RETURNED")).toBeGreaterThanOrEqual(0);
  });

  it("takvim tarih çakışması ve 6 haneli teslim kodu yardımcıları doğru çalışır", () => {
    const todayIso = toIsoDateKey(new Date("2026-12-20T12:00:00Z"));
    expect(todayIso).toBe("2026-12-20");
    expect(formatTurkishDateShort("2026-12-20")).toMatch(/20/);
    expect(calculateBorrowDays("2026-12-22", "2026-12-25")).toBe(4);
    expect(
      doDateRangesOverlap(
        "2026-12-22",
        "2026-12-25",
        "2026-12-24",
        "2026-12-27",
      ),
    ).toBe(true);
    expect(
      doDateRangesOverlap(
        "2026-12-22",
        "2026-12-25",
        "2026-12-26",
        "2026-12-28",
      ),
    ).toBe(false);

    const code = generateSixDigitCode();
    expect(code).toMatch(/^\d{6}$/);
    const requestId = "11111111-1111-4111-8111-111111111111";
    const hash = hashOneTimeCode(requestId, "handover", code);
    expect(verifyOneTimeCode(requestId, "handover", code, hash)).toBe(true);
    expect(verifyOneTimeCode(requestId, "handover", "000000", hash)).toBe(
      false,
    );
    expect(getActiveCodePhase(hash)).toBe("handover");
    const returnHash = hashOneTimeCode(requestId, "return", code);
    expect(getActiveCodePhase(returnHash)).toBe("return");
    expect(getActiveCodePhase(null)).toBeNull();
    expect(getActiveCodePhase("invalid-format")).toBeNull();
  });

  it("güvenlik başlıkları üretim ve geliştirme ortamında CSP ve HSTS üretir", () => {
    const prodCsp = buildContentSecurityPolicy(false);
    const devCsp = buildContentSecurityPolicy(true);
    expect(prodCsp).toContain("upgrade-insecure-requests");
    expect(prodCsp).not.toContain("'unsafe-eval'");
    expect(devCsp).toContain("'unsafe-eval'");

    const headers = getSecurityHeaders(false);
    expect(headers.some((h) => h.key === "Strict-Transport-Security")).toBe(
      true,
    );
    expect(headers.some((h) => h.key === "X-Frame-Options")).toBe(true);
  });

  it("Zod doğrulama şemaları geçersiz girdileri ve moderasyon kurallarını reddeder", () => {
    expect(
      submitReportActionSchema.safeParse({
        reason: "SPAM",
        details: "Hedef belirtilmeden gönderilen uzun rapor metni.",
      }).success,
    ).toBe(false);

    expect(
      moderateReportUpdateSchema.safeParse({
        reportId: "11111111-1111-4111-8111-111111111111",
        status: "INVALID_STATUS",
      }).success,
    ).toBe(false);

    expect(
      createItemSchema.safeParse({
        title: "Test Matkap",
        description: "Test açıklama metni en az yirmi karakter uzunluğunda.",
        category: "INVALID_CAT",
        condition: "INVALID_COND",
        sharingType: "INVALID_TYPE",
        approxLat: 40.99,
        approxLng: 29.02,
      }).success,
    ).toBe(false);

    expect(
      createBorrowRequestSchema.safeParse({
        itemId: "11111111-1111-4111-8111-111111111111",
        startDate: "2026-12-25T10:00:00Z",
        endDate: "2026-12-20T10:00:00Z",
      }).success,
    ).toBe(false);

    expect(
      createNeedRequestSchema.safeParse({
        title: "Matkap arıyorum",
        description: "Hafta sonu için kısa süreli matkap ihtiyacım var.",
        category: "TOOLS",
        urgency: "INVALID_URG",
        neededFrom: "2026-12-25T10:00:00Z",
        neededUntil: "2026-12-20T10:00:00Z",
        approxLat: 40.99,
        approxLng: 29.02,
      }).success,
    ).toBe(false);

    expect(
      createReportSchema.safeParse({
        reason: "INVALID_REASON",
        details: "Uzun bir rapor açıklaması metni burada yer alıyor.",
      }).success,
    ).toBe(false);

    expect(
      createReviewSchema.safeParse({
        borrowRequestId: "11111111-1111-4111-8111-111111111111",
        targetUserId: "22222222-2222-4222-8222-222222222222",
        rating: 5,
        comment: "Harika komşu",
      }).success,
    ).toBe(true);
  });
});
