import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      "x-forwarded-for": "198.51.100.66",
    }),
  cookies: async () => ({
    get: () => undefined,
    getAll: () => [],
    set: () => {},
  }),
}));

import { GET as discoveryItemsRoute } from "@/app/api/discovery/items/route";
import { SEARCH_DEBOUNCE_MS } from "@/components/discovery/discovery-client-shell";
import { resetLocalDevStateForTest } from "@/lib/auth/local-dev-store";
import {
  buildPostgisHybridDiscoverySqlSpec,
  searchNearbyItems,
} from "@/lib/discovery/discovery-service";
import { resetInMemoryRateLimitsForTest } from "@/lib/ratelimit";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
  MIN_PRIVACY_RADIUS_METERS,
} from "@/lib/security/location-privacy";
import {
  decodeDiscoveryCursor,
  discoveryQuerySchema,
  encodeDiscoveryCursor,
  getNextLargerRadius,
} from "@/lib/validations/discovery";

const CAFERAGA_CENTER = { lat: 40.9879, lng: 29.0268 };

describe("Faz 6 — Konum Bazlı Keşif (PostGIS ST_DWithin), Hibrit Arama, Gizlilik Korumalı Harita ve Cursor Pagination", () => {
  beforeEach(() => {
    resetLocalDevStateForTest();
    resetInMemoryRateLimitsForTest();
  });

  it("Zod şeması yarıçap (500m, 1km, 3km, 5km), koordinat çifti ve cursor imlecini sıkı doğrular", () => {
    for (const validRadius of [500, 1000, 3000, 5000]) {
      const ok = discoveryQuerySchema.safeParse({
        radiusMeters: String(validRadius),
        lat: "40.9879",
        lng: "29.0268",
      });
      expect(ok.success).toBe(true);
    }

    expect(
      discoveryQuerySchema.safeParse({ radiusMeters: "750" }).success,
    ).toBe(false);
    expect(
      discoveryQuerySchema.safeParse({ radiusMeters: "15000" }).success,
    ).toBe(false);
    expect(discoveryQuerySchema.safeParse({ lat: "40.9879" }).success).toBe(
      false,
    );
    expect(
      discoveryQuerySchema.safeParse({ lat: "95", lng: "29" }).success,
    ).toBe(false);
    expect(discoveryQuerySchema.safeParse({ q: "a".repeat(161) }).success).toBe(
      false,
    );
    expect(
      discoveryQuerySchema.safeParse({ cursor: "not-valid-base64-json" })
        .success,
    ).toBe(false);

    const encoded = encodeDiscoveryCursor({
      id: "aaaaaaaa-1111-4111-8111-111111111111",
      createdAt: "2026-12-01T10:00:00.000Z",
      offsetRank: 2,
    });
    const decoded = decodeDiscoveryCursor(encoded);
    expect(decoded?.id).toBe("aaaaaaaa-1111-4111-8111-111111111111");
    expect(decoded?.offsetRank).toBe(2);

    expect(getNextLargerRadius(500)).toBe(1000);
    expect(getNextLargerRadius(1000)).toBe(3000);
    expect(getNextLargerRadius(3000)).toBe(5000);
    expect(getNextLargerRadius(5000)).toBeNull();
  });

  it("PostGIS ST_DWithin + pgvector kosinüs benzerliği + cursor-based pagination SQL spesifikasyonunu doğru üretir", () => {
    const spec = buildPostgisHybridDiscoverySqlSpec({
      hasQuery: true,
      hasCursor: true,
      statusFilter: "AVAILABLE",
      radiusMeters: 3000,
    });

    expect(spec.usesStDWithin).toBe(true);
    expect(spec.usesPgVectorCosine).toBe(true);
    expect(spec.usesCursorPagination).toBe(true);
    expect(spec.allowedStatuses).toEqual(["AVAILABLE"]);
    expect(spec.sqlPreview).toContain("ST_DWithin");
    expect(spec.sqlPreview).toContain("ST_Distance");
    expect(spec.sqlPreview).toContain("i.embedding <=>");
    expect(spec.sqlPreview).toContain("(i.created_at, i.id) <");
  });

  it("yarıçap filtrelemesi (500m -> 1km -> 3km -> 5km) uzak mahalleleri dışlar ve yakını listeler", async () => {
    const within500m = await searchNearbyItems(
      discoveryQuerySchema.parse({
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 500,
      }),
    );

    const within3km = await searchNearbyItems(
      discoveryQuerySchema.parse({
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 3000,
      }),
    );

    const within5km = await searchNearbyItems(
      discoveryQuerySchema.parse({
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 5000,
      }),
    );

    // 500m içinde yalnızca Caferağa eşyası gelmeli (Rasimpaşa ve Beşiktaş Abbasağa hariç)
    expect(within500m.items.length).toBeGreaterThanOrEqual(1);
    expect(
      within500m.items.every((item) => item.neighborhoodName === "Caferağa"),
    ).toBe(true);

    // 3km içinde Kadıköy mahalleleri (Caferağa, Moda, Rasimpaşa) gelir, Beşiktaş Abbasağa (~6.8km) dışlanır
    expect(within3km.totalInRadius).toBeGreaterThan(within500m.totalInRadius);
    expect(
      within3km.items.some((item) => item.neighborhoodName === "Moda"),
    ).toBe(true);
    expect(
      within3km.items.some((item) => item.neighborhoodName === "Rasimpaşa"),
    ).toBe(true);
    expect(
      within5km.items.some((item) => item.neighborhoodName === "Abbasağa"),
    ).toBe(false);
  });

  it('hibrit doğal dil araması ("hafta sonu kamp için mat ve çadır") kamp ekipmanlarını en üstte sıralar ve kategori filtresiyle birleşir', async () => {
    const hybridResult = await searchNearbyItems(
      discoveryQuerySchema.parse({
        q: "hafta sonu kamp için mat ve çadır",
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 3000,
      }),
    );

    expect(hybridResult.items.length).toBeGreaterThanOrEqual(2);
    const topTwoCategories = hybridResult.items
      .slice(0, 2)
      .map((i) => i.category);
    expect(topTwoCategories).toEqual(["CAMPING", "CAMPING"]);
    expect(
      hybridResult.items[0]?.matchType === "hybrid" ||
        hybridResult.items[0]?.matchType === "keyword" ||
        hybridResult.items[0]?.matchType === "semantic",
    ).toBe(true);

    // Kategori filtresiyle daraltma
    const toolsOnly = await searchNearbyItems(
      discoveryQuerySchema.parse({
        category: "TOOLS",
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 3000,
      }),
    );
    expect(toolsOnly.items.length).toBeGreaterThanOrEqual(1);
    expect(toolsOnly.items.every((i) => i.category === "TOOLS")).toBe(true);

    // Eşleşmeyen sorguda boş sonuç (Empty State tetiklenir)
    const emptyResult = await searchNearbyItems(
      discoveryQuerySchema.parse({
        q: "xzq99812-olmayan-uzay-gemisi",
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 500,
      }),
    );
    expect(emptyResult.items).toHaveLength(0);
  });

  it("cursor-based pagination tekil sayfalar döndürür ve tekrar kayıt üretmez", async () => {
    const page1 = await searchNearbyItems(
      discoveryQuerySchema.parse({
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 3000,
        sort: "newest",
        limit: 2,
      }),
    );

    expect(page1.items).toHaveLength(2);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await searchNearbyItems(
      discoveryQuerySchema.parse({
        lat: CAFERAGA_CENTER.lat,
        lng: CAFERAGA_CENTER.lng,
        radiusMeters: 3000,
        sort: "newest",
        limit: 2,
        cursor: page1.nextCursor!,
      }),
    );

    expect(page2.items.length).toBeGreaterThanOrEqual(1);
    const page1Ids = new Set(page1.items.map((i) => i.id));
    for (const item of page2.items) {
      expect(page1Ids.has(item.id)).toBe(false);
    }
  });

  it("GET /api/discovery/items tam ev koordinatı veya PII sızdırmaz, geçersiz parametrede 400 ve limit aşımında 429 döner", async () => {
    // 1. Geçersiz yarıçap -> 400
    const badRes = await discoveryItemsRoute(
      new NextRequest(
        "http://localhost:3000/api/discovery/items?radiusMeters=999",
      ),
    );
    expect(badRes.status).toBe(400);

    // 2. Geçerli sorgu -> 200 ve gizlilik denetimi
    const exactHouseCoords = { lat: 40.9881234, lng: 29.0273456 };
    const expectedBlurredCenter = blurCoordinates(
      exactHouseCoords,
      DEFAULT_PRIVACY_RADIUS_METERS,
    );

    const okRes = await discoveryItemsRoute(
      new NextRequest(
        `http://localhost:3000/api/discovery/items?lat=${exactHouseCoords.lat}&lng=${exactHouseCoords.lng}&radiusMeters=3000&q=kamp`,
      ),
    );
    expect(okRes.status).toBe(200);

    const rawJson = await okRes.text();
    // PII ve kesin koordinat sızıntısı olmamalı
    expect(rawJson).not.toContain("ayse@komsu.local");
    expect(rawJson).not.toContain("burak@komsu.local");
    expect(rawJson).not.toContain("phoneHash");
    expect(rawJson).not.toContain("40.9881234");
    expect(rawJson).not.toContain("29.0273456");

    const parsed = JSON.parse(rawJson) as {
      ok: boolean;
      data: {
        searchCenter: { lat: number; lng: number; radiusMeters: number };
        items: Array<{
          mapZone: {
            centerLat: number;
            centerLng: number;
            radiusMeters: number;
          };
          distanceBucketMeters: number;
        }>;
      };
    };

    expect(parsed.ok).toBe(true);
    expect(parsed.data.searchCenter.lat).toBe(expectedBlurredCenter.approxLat);
    expect(parsed.data.searchCenter.lng).toBe(expectedBlurredCenter.approxLng);

    for (const item of parsed.data.items) {
      expect(item.mapZone.radiusMeters).toBeGreaterThanOrEqual(
        MIN_PRIVACY_RADIUS_METERS,
      );
      expect(item.distanceBucketMeters % 100).toBe(0);
    }

    // 3. Discovery rate limit (60 istek / dakika) -> 61. istek 429 dönmeli
    resetInMemoryRateLimitsForTest();
    let lastStatus = 200;
    for (let i = 0; i < 61; i += 1) {
      const res = await discoveryItemsRoute(
        new NextRequest(
          "http://localhost:3000/api/discovery/items?radiusMeters=1000",
        ),
      );
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  it("harita bileşeni next/dynamic (ssr: false) ile yüklenir, tam ev pini (Marker) kullanmaz ve arama 300ms debounce uygular", () => {
    expect(SEARCH_DEBOUNCE_MS).toBe(300);

    const dynamicMapSource = fs.readFileSync(
      path.resolve(
        __dirname,
        "../components/discovery/discovery-map-dynamic.tsx",
      ),
      "utf8",
    );
    expect(dynamicMapSource).toContain('import dynamic from "next/dynamic"');
    expect(dynamicMapSource).toContain("ssr: false");

    const mapComponentSource = fs.readFileSync(
      path.resolve(
        __dirname,
        "../components/discovery/neighborhood-discovery-map.tsx",
      ),
      "utf8",
    );
    expect(mapComponentSource).toContain("Circle");
    expect(mapComponentSource).not.toMatch(/<\s*Marker\b/);
  });
});
