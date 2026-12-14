import { beforeEach, describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  getSecurityHeaders,
} from "@/lib/security/headers";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
  MIN_PRIVACY_RADIUS_METERS,
} from "@/lib/security/location-privacy";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
  RATE_LIMIT_TIERS,
  resetInMemoryRateLimitsForTest,
} from "@/lib/ratelimit";
import {
  BORROW_REQUEST_STATUSES,
  createBorrowRequestSchema,
  createItemSchema,
  createReportSchema,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ITEM_SHARING_TYPES,
  ITEM_STATUSES,
  itemImageUploadSchema,
  NEED_REQUEST_STATUSES,
  NEED_URGENCIES,
  REPORT_REASONS,
  REPORT_STATUSES,
  validateWithZod,
  VERIFICATION_LEVELS,
} from "@/lib/validations";
import {
  BADGE_TONE_CLASSES,
  BORROW_REQUEST_STATUS_BADGES,
  ITEM_CATEGORY_LABELS,
  ITEM_CONDITION_BADGES,
  ITEM_SHARING_TYPE_BADGES,
  ITEM_STATUS_BADGES,
  NEED_REQUEST_STATUS_BADGES,
  NEED_URGENCY_BADGES,
  REPORT_REASON_LABELS,
  REPORT_STATUS_BADGES,
  VERIFICATION_LEVEL_BADGES,
} from "@/lib/constants/status-badges";

describe("Faz 2 — Güvenlik Başlıkları (CSP, X-Frame-Options, Referrer-Policy, HSTS)", () => {
  it("production ortamında sıkı güvenlik başlıklarını eksiksiz üretir", () => {
    const headers = getSecurityHeaders(false);
    const map = new Map(headers.map((h) => [h.key, h.value]));

    expect(map.get("X-Frame-Options")).toBe("DENY");
    expect(map.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(map.get("Strict-Transport-Security")).toContain("max-age=63072000");
    expect(map.get("Strict-Transport-Security")).toContain("includeSubDomains");
    expect(map.get("X-Content-Type-Options")).toBe("nosniff");

    const csp = buildContentSecurityPolicy(false);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("'unsafe-eval'");
  });
});

describe("Faz 2 — Konum Gizliliği (~500m Mahalle Bulanıklaştırma)", () => {
  it("kesin ev koordinatlarını ~500m mahalle ızgara merkezine yuvarlar", () => {
    const exactHomeA = { lat: 40.9905123, lng: 29.0275489 };
    const nearbyApartmentB = { lat: 40.9906211, lng: 29.0276123 };

    const blurredA = blurCoordinates(exactHomeA);
    const blurredB = blurCoordinates(nearbyApartmentB);

    expect(blurredA.approxRadiusMeters).toBe(DEFAULT_PRIVACY_RADIUS_METERS);
    expect(blurredA.approxLat).not.toBe(exactHomeA.lat);
    expect(blurredA.approxLng).not.toBe(exactHomeA.lng);
    // Aynı sokaktaki iki komşu aynı bulanık hücre merkezini paylaşır
    expect(blurredA).toEqual(blurredB);
  });

  it("minimum 300m gizlilik yarıçapının altına inmeyi engeller", () => {
    const blurred = blurCoordinates({ lat: 41.0082, lng: 28.9784 }, 50);
    expect(blurred.approxRadiusMeters).toBe(MIN_PRIVACY_RADIUS_METERS);
  });
});

describe("Faz 2 — Zod 3.24.x Sunucu Doğrulaması ve Türkçe UX Hata Mesajları", () => {
  it("geçersiz görsel uzantısı ve 5 MB üzeri yüklemeleri anlaşılır Türkçe mesajla reddeder", () => {
    const badImage = validateWithZod(itemImageUploadSchema, {
      fileName: "zararli-dosya.svg",
      mimeType: "image/svg+xml",
      sizeBytes: 8 * 1024 * 1024,
      altText: "ab",
    });

    expect(badImage.ok).toBe(false);
    if (!badImage.ok) {
      expect(badImage.fieldErrors.mimeType?.[0]).toContain("WebP");
      expect(badImage.fieldErrors.sizeBytes?.[0]).toContain("5 MB");
      expect(badImage.fieldErrors.fileName?.[0]).toContain("uzantı");
    }
  });

  it("ödünç alma talebinde iade tarihinin başlangıçtan önce olmasını engeller", () => {
    const res = validateWithZod(createBorrowRequestSchema, {
      itemId: "550e8400-e29b-41d4-a716-446655440000",
      startDate: "2026-12-20T10:00:00Z",
      endDate: "2026-12-18T10:00:00Z",
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.message).toContain("İade tarihi");
    }
  });

  it("hedefsiz güvenlik raporunu ve düşük gizlilik yarıçaplı ilanı reddeder", () => {
    const badReport = validateWithZod(createReportSchema, {
      reason: "SPAM",
      details: "Bu ilan reklam içeriyor ve komşuluk kurallarına aykırı.",
    });
    expect(badReport.ok).toBe(false);

    const badItem = validateWithZod(createItemSchema, {
      title: "Darbeli Matkap",
      description:
        "Duvar delmek için uçlarıyla birlikte çalışır durumda matkap.",
      category: "TOOLS",
      location: { lat: 40.99, lng: 29.02, radiusMeters: 100 },
    });
    expect(badItem.ok).toBe(false);
    if (!badItem.ok) {
      expect(badItem.fieldErrors["location.radiusMeters"]?.[0]).toContain(
        "300 metre",
      );
    }
  });
});

describe("Faz 2 — Upstash Ratelimit 2.0.x Altyapısı ve Türkçe Hız Sınırı Yanıtları", () => {
  beforeEach(() => {
    resetInMemoryRateLimitsForTest();
  });

  it("auth katmanında limit aşıldığında 429 durumu, Retry-After başlığı ve Türkçe mesaj döner", async () => {
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.42, 10.0.0.1",
    });
    const clientId = extractClientIdentifier(headers);
    expect(clientId).toBe("ip:203.0.113.42");

    for (let i = 0; i < RATE_LIMIT_TIERS.auth.requests; i++) {
      const okResult = await checkRateLimit("auth", clientId);
      expect(okResult.success).toBe(true);
    }

    const blocked = await checkRateLimit("auth", clientId);
    expect(blocked.success).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.message).toContain("Çok fazla");
    expect(blocked.message).toContain("saniye");

    const response = createRateLimitErrorResponse(blocked);
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBeTruthy();
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
  });
});

describe("Faz 2 — Veritabanı Enum Değerleri ile UI Durum Rozeti Eşleşmesi", () => {
  it("tüm veritabanı enum değerlerini eksiksiz Türkçe rozet ve tasarım token'larıyla eşleştirir", () => {
    expect(Object.keys(ITEM_STATUS_BADGES).sort()).toEqual(
      [...ITEM_STATUSES].sort(),
    );
    expect(Object.keys(ITEM_CONDITION_BADGES).sort()).toEqual(
      [...ITEM_CONDITIONS].sort(),
    );
    expect(Object.keys(ITEM_SHARING_TYPE_BADGES).sort()).toEqual(
      [...ITEM_SHARING_TYPES].sort(),
    );
    expect(Object.keys(ITEM_CATEGORY_LABELS).sort()).toEqual(
      [...ITEM_CATEGORIES].sort(),
    );
    expect(Object.keys(BORROW_REQUEST_STATUS_BADGES).sort()).toEqual(
      [...BORROW_REQUEST_STATUSES].sort(),
    );
    expect(Object.keys(VERIFICATION_LEVEL_BADGES).sort()).toEqual(
      [...VERIFICATION_LEVELS].sort(),
    );
    expect(Object.keys(NEED_URGENCY_BADGES).sort()).toEqual(
      [...NEED_URGENCIES].sort(),
    );
    expect(Object.keys(NEED_REQUEST_STATUS_BADGES).sort()).toEqual(
      [...NEED_REQUEST_STATUSES].sort(),
    );
    expect(Object.keys(REPORT_STATUS_BADGES).sort()).toEqual(
      [...REPORT_STATUSES].sort(),
    );
    expect(Object.keys(REPORT_REASON_LABELS).sort()).toEqual(
      [...REPORT_REASONS].sort(),
    );

    // Rastgele hex kodu kullanılmadığını doğrula (.cursor/rules/04-frontend-design.mdc #1)
    for (const style of Object.values(BADGE_TONE_CLASSES)) {
      expect(style.container).not.toMatch(/#[0-9a-fA-F]{3,8}/);
      expect(style.dot).not.toMatch(/#[0-9a-fA-F]{3,8}/);
    }
  });
});
