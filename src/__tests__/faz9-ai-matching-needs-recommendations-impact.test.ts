import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import {
  getLocalDevState,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import {
  buildPostgisNeedMatchSqlSpec,
  createNeedRequestWithAiMatching,
  listNearbyNeedRequests,
  MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY,
  offerToFulfillNeed,
  updateNeedRequestStatus,
} from "@/lib/needs/need-service";
import { listNotificationsForUser } from "@/lib/notifications/notification-service";
import { getPersonalizedNearbyRecommendations } from "@/lib/recommendations/recommendation-service";
import { getSustainabilityImpactSummary } from "@/lib/sustainability/impact-service";

const AYSE_ID = "11111111-1111-4111-8111-111111111111"; // Caferağa, Kadıköy (Matkap & Merdiven sahibi)
const BURAK_ID = "22222222-2222-4222-8222-222222222222"; // Moda, Kadıköy (Çadır sahibi)
const SELIN_ID = "33333333-3333-4333-8333-333333333333"; // Rasimpaşa, Kadıköy
const KEREM_ID = "44444444-4444-4444-8444-444444444444"; // Abbasağa, Beşiktaş (~6.8km uzak)

describe("Faz 9 — AI Akıllı Eşleştirme, İhtiyaç İlanları, Öneri Motoru ve Sürdürülebilirlik", () => {
  beforeEach(() => {
    resetLocalDevStateForTest();
  });

  it("PostGIS ST_DWithin + pgvector kosinüs benzerliği SQL şablonunu yarıçap sınırıyla üretir", () => {
    const spec = buildPostgisNeedMatchSqlSpec(2000);
    expect(spec.usesStDWithin).toBe(true);
    expect(spec.usesPgVectorCosine).toBe(true);
    expect(spec.excludesRequester).toBe(true);
    expect(spec.availableOnly).toBe(true);
    expect(spec.maxRadiusMeters).toBe(2000);
    expect(spec.sqlPreview).toContain("ST_DWithin");
    expect(spec.sqlPreview).toContain("i.embedding <=>");
    expect(spec.sqlPreview).toContain("i.owner_id <> $requester_id::uuid");

    // Güvenlik: 10km istense bile MAX_AI_MATCH_RADIUS_METERS (3000m) ile kırpılır
    const capped = buildPostgisNeedMatchSqlSpec(10000);
    expect(capped.maxRadiusMeters).toBe(3000);
  });

  it("İhtiyacım Var ilanı açıldığında açık sokak adresini reddeder, geçerli ilanda yakındaki matkabı AI ile eşleştirip komşuya bildirim gönderir ve yarıçap dışını sızdırmaz", async () => {
    // 1. Gizlilik kontrolü: Açık ev adresi içeren ihtiyaç ilanı reddedilir
    const privacyBlocked = await createNeedRequestWithAiMatching(
      {
        requesterId: SELIN_ID,
        requesterDisplayName: "Selin A.",
        fallbackCenter: { lat: 40.9951, lng: 29.0309 },
        input: {
          title: "Acil matkap lazım",
          description:
            "Moda Caddesi No: 14 Daire: 5 adresime 1 saatliğine matkap getirebilecek var mı?",
          category: "TOOLS",
          urgency: "HIGH",
        },
      },
      null,
    );
    expect(privacyBlocked.ok).toBe(false);
    if (!privacyBlocked.ok) {
      expect(privacyBlocked.code).toBe("PRIVACY_VIOLATION");
    }

    // 2. Geçerli ihtiyaç ilanı -> Rasimpaşa/Kadıköy'den matkap aranıyor
    const created = await createNeedRequestWithAiMatching(
      {
        requesterId: SELIN_ID,
        requesterDisplayName: "Selin A.",
        fallbackCenter: { lat: 40.9951, lng: 29.0309 },
        fallbackNeighborhood: {
          neighborhoodName: "Rasimpaşa",
          districtName: "Kadıköy",
          cityName: "İstanbul",
        },
        input: {
          title: "Bu hafta sonu raf montajı için darbeli matkap lazım",
          description:
            "Cumartesi günü kitaplık ve duvar rafı sabitleyeceğim. 1 günlüğüne darbeli matkap ve uç seti ödünç verebilecek komşu var mı?",
          category: "TOOLS",
          urgency: "HIGH",
        },
        matchRadiusMeters: 2000,
      },
      null,
    );

    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.needRequest.status).toBe("OPEN");
    expect(created.matchedItems.length).toBeGreaterThan(0);

    // Ayşe'nin Caferağa'daki darbeli matkabı eşleşmiş ve Ayşe'ye bildirim gitmiş olmalı
    const ayseMatch = created.matchedItems.find((m) => m.ownerId === AYSE_ID);
    expect(ayseMatch).toBeDefined();
    expect(ayseMatch?.notified).toBe(true);

    // Güvenlik: Beşiktaş'taki (6.8km uzak) Kerem'in eşyaları asla eşleşmemeli / sızmamalı
    const keremLeak = created.matchedItems.find((m) => m.ownerId === KEREM_ID);
    expect(keremLeak).toBeUndefined();

    // Ayşe'nin bildirim kutusunda NEED_MATCH_SUGGESTION olmalı
    const ayseNotifs = await listNotificationsForUser(AYSE_ID, { limit: 15 });
    const aiNotif = ayseNotifs.notifications.find(
      (n) =>
        n.type === "NEED_MATCH_SUGGESTION" &&
        n.href?.includes(created.needRequest.id),
    );
    expect(aiNotif).toBeDefined();
  });

  it("AI eşleştirme bildirimlerinde alıcı başına günlük spam sınırını uygular", async () => {
    // Selin art arda 4 kez matkap ihtiyacı açar -> Ayşe en fazla MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY (3) bildirim alabilir
    let spamCappedDetected = false;

    for (let i = 1; i <= MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY + 1; i += 1) {
      const res = await createNeedRequestWithAiMatching(
        {
          requesterId: SELIN_ID,
          requesterDisplayName: "Selin A.",
          fallbackCenter: { lat: 40.9951, lng: 29.0309 },
          input: {
            title: `Darbeli matkap ve tornavida seti ihtiyacı #${i}`,
            description:
              "Evdeki dolap ve raf montajı için birkaç saatliğine darbeli matkap ödünç alabilir miyim?",
            category: "TOOLS",
            urgency: "MEDIUM",
          },
          matchRadiusMeters: 2000,
        },
        null,
      );
      expect(res.ok).toBe(true);
      if (res.ok) {
        const ayseEntry = res.matchedItems.find((m) => m.ownerId === AYSE_ID);
        if (i > MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY) {
          expect(ayseEntry?.notified).toBe(false);
          expect(ayseEntry?.skipReason).toBe("spam-cap");
          spamCappedDetected = true;
        }
      }
    }

    expect(spamCappedDetected).toBe(true);

    const ayseNotifs = await listNotificationsForUser(AYSE_ID, { limit: 30 });
    const aiMatchNotifs = ayseNotifs.notifications.filter(
      (n) => n.type === "NEED_MATCH_SUGGESTION",
    );
    expect(aiMatchNotifs.length).toBe(
      MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY,
    );
  });

  it("tek tıkla 'Bende Var, Paylaşabilirim' teklifi durumu MATCHED yapar, mükerrer/kendi kendine teklifi engeller ve FULFILLED geçişini doğrular", async () => {
    const feed = await listNearbyNeedRequests({
      viewerUserId: AYSE_ID,
      center: { lat: 40.9879, lng: 29.0268 },
      query: { radiusMeters: 3000 as never },
    }).catch(() =>
      listNearbyNeedRequests({
        viewerUserId: AYSE_ID,
        center: { lat: 40.9879, lng: 29.0268 },
        query: { radiusMeters: 2000 },
      }),
    );

    const selinNeed = feed.needs.find((n) => n.requesterId === SELIN_ID);
    expect(selinNeed).toBeDefined();
    // Ayşe'nin matkabı Selin'in ihtiyacına yerel AI önerisi olarak eşleşmiş olmalı
    expect(selinNeed!.viewerMatchingItems.length).toBeGreaterThan(0);

    // 1. Selin kendi ilanına teklif veremez
    const selfOffer = await offerToFulfillNeed({
      helperId: SELIN_ID,
      helperDisplayName: "Selin A.",
      input: { needRequestId: selinNeed!.id },
    });
    expect(selfOffer.ok).toBe(false);
    if (!selfOffer.ok) {
      expect(selfOffer.code).toBe("FORBIDDEN");
    }

    // 2. Ayşe tek tıkla "Bende Var, Paylaşabilirim" teklifi gönderir
    const firstOffer = await offerToFulfillNeed({
      helperId: AYSE_ID,
      helperDisplayName: "Ayşe Y.",
      input: {
        needRequestId: selinNeed!.id,
        itemId: selinNeed!.viewerMatchingItems[0]!.id,
      },
    });
    expect(firstOffer.ok).toBe(true);
    if (firstOffer.ok) {
      expect(firstOffer.updatedStatus).toBe("MATCHED");
      expect(firstOffer.offer.itemId).toBe(
        selinNeed!.viewerMatchingItems[0]!.id,
      );
    }

    // Selin'e NEED_OFFER_RECEIVED bildirimi ulaşmış olmalı
    const selinNotifs = await listNotificationsForUser(SELIN_ID, { limit: 10 });
    expect(
      selinNotifs.notifications.some((n) => n.type === "NEED_OFFER_RECEIVED"),
    ).toBe(true);

    // 3. Ayşe aynı ilana ikinci kez teklif gönderemez
    const duplicateOffer = await offerToFulfillNeed({
      helperId: AYSE_ID,
      helperDisplayName: "Ayşe Y.",
      input: { needRequestId: selinNeed!.id },
    });
    expect(duplicateOffer.ok).toBe(false);
    if (!duplicateOffer.ok) {
      expect(duplicateOffer.code).toBe("DUPLICATE_OFFER");
    }

    // 4. Ayşe başkasının ilanını kapatamaz; Selin FULFILLED yapabilir
    const forbiddenClose = await updateNeedRequestStatus({
      actorUserId: AYSE_ID,
      input: { needRequestId: selinNeed!.id, status: "FULFILLED" },
    });
    expect(forbiddenClose.ok).toBe(false);

    const fulfilled = await updateNeedRequestStatus({
      actorUserId: SELIN_ID,
      input: { needRequestId: selinNeed!.id, status: "FULFILLED" },
    });
    expect(fulfilled.ok).toBe(true);
    if (fulfilled.ok) {
      expect(fulfilled.status).toBe("FULFILLED");
    }
  });

  it("Ana sayfa öneri motoru kullanıcının konumuna ve geçmiş ilgilerine göre yalnızca yarıçap içi müsait eşyaları sıralar", async () => {
    const recs = await getPersonalizedNearbyRecommendations({
      userId: SELIN_ID,
      center: { lat: 40.9951, lng: 29.0309 },
      radiusMeters: 2500,
      limit: 6,
    });

    expect(recs.items.length).toBeGreaterThan(0);
    // Selin'in matkap (TOOLS) ihtiyacı olduğu için kişiselleştirilmiş olmalı
    expect(recs.personalized).toBe(true);
    expect(recs.interestCategories).toContain("TOOLS");

    // Hiçbir öneri Selin'in kendi eşyası veya 2.5km yarıçap dışı olmamalı
    const state = getLocalDevState();
    for (const item of recs.items) {
      const raw = state.items.get(item.id);
      expect(raw?.ownerId).not.toBe(SELIN_ID);
      expect(raw?.status).toBe("AVAILABLE");
      expect(item.distanceBucketMeters).toBeLessThanOrEqual(3000);
      expect(item.recommendationReason.length).toBeGreaterThan(5);
    }
  });

  it("Sürdürülebilirlik etki sayacı mahalle ve kullanıcı bazlı paylaşım, CO2e tasarrufu ve kategori dağılımını hesaplar", async () => {
    const impact = await getSustainabilityImpactSummary({
      userId: AYSE_ID,
      neighborhoodName: "Caferağa",
      districtName: "Kadıköy",
    });

    expect(impact.neighborhoodSharesCount).toBeGreaterThan(0);
    expect(impact.neighborhoodCo2SavedKg).toBeGreaterThan(0);
    expect(impact.neighborhoodMoneySavedTry).toBeGreaterThan(0);
    expect(impact.equivalentTreesPlanted).toBeGreaterThan(0);
    expect(impact.equivalentCarKmAvoided).toBeGreaterThan(0);
    expect(impact.userSharesCount).toBe(12); // Ayşe'nin seed paylaşım sayısı
    expect(impact.userCo2SavedKg).toBeGreaterThan(0);
    expect(impact.categoryBreakdown.length).toBeGreaterThan(0);
  });

  it("PostgreSQL 16 (PGlite) üzerinde Faz 9 migration, need_offers benzersiz kısıtı ve RLS politikalarını doğrular", async () => {
    const db = new PGlite();

    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
      $$ LANGUAGE SQL STABLE;

      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
      END $$;

      CREATE TYPE "notification_type" AS ENUM (
        'BORROW_REQUEST_CREATED',
        'BORROW_REQUEST_APPROVED',
        'BORROW_REQUEST_REJECTED',
        'BORROW_REQUEST_CANCELLED',
        'HANDOVER_CONFIRMED',
        'RETURN_CONFIRMED',
        'RETURN_REMINDER',
        'NEW_MESSAGE'
      );

      CREATE TABLE "users" ("id" UUID PRIMARY KEY, "email" TEXT NOT NULL);
      CREATE TABLE "items" ("id" UUID PRIMARY KEY, "owner_id" UUID NOT NULL);
      CREATE TABLE "need_requests" (
        "id" UUID PRIMARY KEY,
        "requester_id" UUID NOT NULL
      );
    `);

    const faz9SqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261220170000_faz9_need_offers_and_ai_match_notifications/migration.sql",
    );
    const faz9Sql = readFileSync(faz9SqlPath, "utf-8");
    await db.exec(faz9Sql);

    // Yeni notification_type enum değerleri eklenmiş olmalı
    const enumRows = await db.query<{ enumlabel: string }>(
      `SELECT e.enumlabel
       FROM pg_enum e
       JOIN pg_type t ON t.oid = e.enumtypid
       WHERE t.typname = 'notification_type';`,
    );
    const labels = enumRows.rows.map((r) => r.enumlabel);
    expect(labels).toContain("NEED_MATCH_SUGGESTION");
    expect(labels).toContain("NEED_OFFER_RECEIVED");

    const needId = "77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const itemId = "66666666-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    await db.exec(`
      GRANT USAGE ON SCHEMA public TO authenticated;
      GRANT SELECT ON TABLE "need_requests" TO authenticated;
      GRANT SELECT, INSERT, DELETE ON TABLE "need_offers" TO authenticated;

      INSERT INTO "users" ("id", "email") VALUES
        ('${AYSE_ID}', 'ayse@komsu.local'),
        ('${SELIN_ID}', 'selin@komsu.local'),
        ('${BURAK_ID}', 'burak@komsu.local');

      INSERT INTO "items" ("id", "owner_id") VALUES ('${itemId}', '${AYSE_ID}');
      INSERT INTO "need_requests" ("id", "requester_id") VALUES ('${needId}', '${SELIN_ID}');
    `);

    // Ayşe, Selin'in ihtiyacına teklif ekleyebilir
    await db.exec(
      `SELECT set_config('request.jwt.claim.sub', '${AYSE_ID}', false);`,
    );
    await db.exec(`SET ROLE authenticated;`);

    await db.exec(`
      INSERT INTO "need_offers" ("need_request_id", "helper_id", "item_id", "message")
      VALUES ('${needId}', '${AYSE_ID}', '${itemId}', 'Bende var, paylaşabilirim!');
    `);

    // Aynı komşu aynı ihtiyaca mükerrer teklif ekleyemez (UNIQUE constraint)
    await expect(
      db.exec(`
        INSERT INTO "need_offers" ("need_request_id", "helper_id", "message")
        VALUES ('${needId}', '${AYSE_ID}', 'İkinci teklif');
      `),
    ).rejects.toThrow();

    // Üçüncü kişi (Burak) Ayşe ile Selin arasındaki teklifi RLS nedeniyle göremez
    await db.exec(`RESET ROLE;`);
    await db.exec(
      `SELECT set_config('request.jwt.claim.sub', '${BURAK_ID}', false);`,
    );
    await db.exec(`SET ROLE authenticated;`);
    const burakView = await db.query(`SELECT id FROM "need_offers";`);
    expect(burakView.rows).toHaveLength(0);

    // İhtiyaç sahibi (Selin) kendi ilanına gelen teklifi görebilir ama kendi kendine teklif ekleyemez
    await db.exec(`RESET ROLE;`);
    await db.exec(
      `SELECT set_config('request.jwt.claim.sub', '${SELIN_ID}', false);`,
    );
    await db.exec(`SET ROLE authenticated;`);
    const selinView = await db.query(`SELECT id FROM "need_offers";`);
    expect(selinView.rows).toHaveLength(1);

    await expect(
      db.exec(`
        INSERT INTO "need_offers" ("need_request_id", "helper_id", "message")
        VALUES ('${needId}', '${SELIN_ID}', 'Kendi kendime teklif');
      `),
    ).rejects.toThrow();

    await db.exec(`RESET ROLE;`);
    await db.close();
  });
});
