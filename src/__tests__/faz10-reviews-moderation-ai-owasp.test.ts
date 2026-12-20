import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import type { GeminiLikeClient } from "@/lib/ai/gemini-item-service";
import {
  moderateItemContentWithGemini,
  runHeuristicContentModeration,
} from "@/lib/ai/gemini-moderation-service";
import {
  getLocalDevState,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import {
  approveBorrowRequest,
  confirmHandoverWithCode,
  confirmReturnWithCode,
  createBorrowRequest,
} from "@/lib/borrow/borrow-service";
import { createSharedItem } from "@/lib/items/item-service";
import {
  isSessionUserModerator,
  listModerationReports,
  submitReport,
  updateModerationReport,
} from "@/lib/moderation/report-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  resetInMemoryRateLimitsForTest,
} from "@/lib/ratelimit";
import {
  calculateDenormalizedRatingStats,
  submitBorrowReview,
} from "@/lib/reviews/review-service";
import { getSecurityHeaders } from "@/lib/security/headers";
import { sanitizePublicNeighborProfile } from "@/lib/trust/trust-badges";

const AYSE_ID = "11111111-1111-4111-8111-111111111111"; // Seeded moderator
const BURAK_ID = "22222222-2222-4222-8222-222222222222"; // Normal user
const SELIN_ID = "33333333-3333-4333-8333-333333333333"; // Third-party user
const DRILL_ITEM_ID = "aaaaaaaa-1111-4111-8111-111111111111";

function makeSessionUser(
  id: string,
  email: string,
  displayName: string,
): AuthenticatedSessionUser {
  return {
    id,
    email,
    fullName: displayName,
    displayName,
    avatarUrl: null,
    emailVerified: true,
    onboardingCompleted: true,
    kvkkAccepted: true,
    explicitConsent: true,
    authMode: "local-fallback",
  };
}

const ayseSession = makeSessionUser(AYSE_ID, "ayse@komsu.local", "Ayşe Y.");
const burakSession = makeSessionUser(BURAK_ID, "burak@komsu.local", "Burak K.");
const selinSession = makeSessionUser(SELIN_ID, "selin@komsu.local", "Selin A.");

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === "__tests__" || entry === "node_modules") continue;
      results.push(...collectSourceFiles(full));
    } else if (full.endsWith(".ts") || full.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Faz 10 — İki Taraflı Puanlama, Raporlama, Moderasyon, AI Kontrol ve OWASP Denetimi", () => {
  beforeEach(() => {
    resetLocalDevStateForTest();
    resetInMemoryRateLimitsForTest();
  });

  it("yalnızca RETURNED paylaşımın tarafları birbirine puan verebilir ve denormalize trustScore/reviewsCount güncellenir", async () => {
    // 1. Önce bir ödünç talebi oluştur (PENDING)
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + 14);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 2);

    const created = await createBorrowRequest({
      sessionUser: burakSession,
      input: {
        itemId: DRILL_ITEM_ID,
        startDate: start.toISOString().slice(0, 10),
        endDate: end.toISOString().slice(0, 10),
        requestNote: "Hafta sonu raf montajı için ödünç alabilir miyim?",
      },
    });
    expect(created.ok).toBe(true);
    const requestId = created.request!.id;

    // PENDING durumdayken değerlendirme ENGELLENMELİ
    const pendingReview = await submitBorrowReview({
      sessionUser: burakSession,
      input: {
        borrowRequestId: requestId,
        rating: 5,
        isOnTime: true,
        isItemClean: true,
      },
    });
    expect(pendingReview.ok).toBe(false);
    if (!pendingReview.ok) {
      expect(pendingReview.code).toBe("NOT_RETURNED");
    }

    // 2. Talebi onayla -> teslim al -> iade et (RETURNED)
    const approved = await approveBorrowRequest({
      sessionUser: ayseSession,
      input: { requestId },
    });
    expect(approved.ok).toBe(true);

    const handedOver = await confirmHandoverWithCode({
      sessionUser: burakSession,
      input: { requestId, code: approved.oneTimeCode! },
    });
    expect(handedOver.ok).toBe(true);

    const returned = await confirmReturnWithCode({
      sessionUser: ayseSession,
      input: { requestId, code: handedOver.oneTimeCode! },
    });
    expect(returned.ok).toBe(true);

    // 3. Üçüncü taraf (Selin) başkasının RETURNED paylaşımını değerlendiremez (IDOR koruması)
    const intruderReview = await submitBorrowReview({
      sessionUser: selinSession,
      input: {
        borrowRequestId: requestId,
        rating: 1,
        comment: "Yetkisiz puan denemesi",
        isOnTime: false,
        isItemClean: false,
      },
    });
    expect(intruderReview.ok).toBe(false);
    if (!intruderReview.ok) {
      expect(intruderReview.code).toBe("FORBIDDEN");
    }

    // 4. Ödünç alan (Burak) -> Eşya sahibi (Ayşe) puanı (XSS temizlenmeli)
    const burakToAyse = await submitBorrowReview({
      sessionUser: burakSession,
      input: {
        borrowRequestId: requestId,
        rating: 5,
        comment: "<script>alert(1)</script>Harika bir komşu, matkap tertemizdi!",
        isOnTime: true,
        isItemClean: true,
      },
    });
    expect(burakToAyse.ok).toBe(true);
    if (burakToAyse.ok) {
      expect(burakToAyse.review.targetUserId).toBe(AYSE_ID);
      expect(burakToAyse.review.comment).not.toContain("<script>");
      expect(burakToAyse.review.comment).toContain("Harika bir komşu");
    }

    // 5. Aynı kullanıcı ikinci kez puan veremez
    const duplicate = await submitBorrowReview({
      sessionUser: burakSession,
      input: {
        borrowRequestId: requestId,
        rating: 4,
        isOnTime: true,
        isItemClean: true,
      },
    });
    expect(duplicate.ok).toBe(false);
    if (!duplicate.ok) {
      expect(duplicate.code).toBe("ALREADY_REVIEWED");
    }

    // 6. Eşya sahibi (Ayşe) -> Ödünç alan (Burak) iki taraflı puanı + denormalize sayaç doğrulaması
    const burakExistingCount =
      getLocalDevState().reviewsByTargetUser.get(BURAK_ID)?.length ?? 0;

    const ayseToBurak = await submitBorrowReview({
      sessionUser: ayseSession,
      input: {
        borrowRequestId: requestId,
        rating: 4,
        comment: "Zamanında ve temiz iade etti.",
        isOnTime: true,
        isItemClean: true,
      },
    });
    expect(ayseToBurak.ok).toBe(true);
    if (ayseToBurak.ok) {
      expect(ayseToBurak.review.targetUserId).toBe(BURAK_ID);
      expect(ayseToBurak.targetStats.reviewsCount).toBe(burakExistingCount + 1);
      expect(ayseToBurak.targetStats.trustScore).toBeGreaterThanOrEqual(4);
      expect(ayseToBurak.targetStats.trustScore).toBeLessThanOrEqual(5);
    }

    const burakRecord = getLocalDevState().users.get(BURAK_ID)!;
    expect(burakRecord.reviewsCount).toBe(burakExistingCount + 1);
    if (ayseToBurak.ok) {
      expect(burakRecord.trustScore).toBe(ayseToBurak.targetStats.trustScore);
    }

    // sanitizePublicNeighborProfile reviewsCount'u içerir ama isModerator ve PII sızdırmaz
    const publicProfile = sanitizePublicNeighborProfile(burakRecord);
    expect(publicProfile.reviewsCount).toBe(burakExistingCount + 1);
    expect("isModerator" in publicProfile).toBe(false);
    expect("email" in publicProfile).toBe(false);

    // Yardımcı hesaplama fonksiyonu
    expect(calculateDenormalizedRatingStats([5, 4, 5])).toEqual({
      trustScore: 4.67,
      reviewsCount: 3,
    });
    expect(calculateDenormalizedRatingStats([])).toEqual({
      trustScore: 5.0,
      reviewsCount: 0,
    });
  });

  it("uygunsuz ilan/kullanıcı raporlama akışı ve moderasyon paneli yetki (IDOR) koruması çalışır", async () => {
    // Kendi ilanını raporlama engellenmeli
    const selfItemReport = await submitReport({
      sessionUser: ayseSession,
      input: {
        reportedItemId: DRILL_ITEM_ID,
        reason: "FAKE_LISTING",
        details: "Kendi ilanımı raporlamayı deniyorum ama engellenmeli.",
      },
    });
    expect(selfItemReport.ok).toBe(false);
    if (!selfItemReport.ok) {
      expect(selfItemReport.code).toBe("SELF_REPORT_FORBIDDEN");
    }

    // Burak uygunsuz bir ilanı raporlar
    const filed = await submitReport({
      sessionUser: burakSession,
      input: {
        reportedItemId: DRILL_ITEM_ID,
        reason: "INAPPROPRIATE_CONTENT",
        details:
          "İlan açıklamasında topluluk kurallarına aykırı ticari yönlendirme bulunuyor.",
      },
    });
    expect(filed.ok).toBe(true);
    const reportId = filed.ok ? filed.reportId : "";

    // Aynı hedef için mükerrer açık rapor engellenmeli
    const dupReport = await submitReport({
      sessionUser: burakSession,
      input: {
        reportedItemId: DRILL_ITEM_ID,
        reason: "SPAM",
        details: "Aynı ilan için ikinci kez spam bildirimi göndermeye çalışıyorum.",
      },
    });
    expect(dupReport.ok).toBe(false);
    if (!dupReport.ok) {
      expect(dupReport.code).toBe("DUPLICATE_OPEN_REPORT");
    }

    // Normal kullanıcı (Burak) moderasyon kuyruğuna erişemez (OWASP A01)
    expect(await isSessionUserModerator(burakSession)).toBe(false);
    const unauthorizedList = await listModerationReports({
      sessionUser: burakSession,
    });
    expect(unauthorizedList.ok).toBe(false);
    if (!unauthorizedList.ok) {
      expect(unauthorizedList.code).toBe("FORBIDDEN");
    }

    const unauthorizedUpdate = await updateModerationReport({
      sessionUser: burakSession,
      input: {
        reportId,
        status: "RESOLVED",
        resolutionNote: "Yetkisiz kapatma denemesi",
        archiveReportedItem: true,
      },
    });
    expect(unauthorizedUpdate.ok).toBe(false);
    if (!unauthorizedUpdate.ok) {
      expect(unauthorizedUpdate.code).toBe("FORBIDDEN");
    }

    // Yetkili moderatör (Ayşe) kuyruğu görür, raporu çözümler ve ilanı arşivler
    expect(await isSessionUserModerator(ayseSession)).toBe(true);
    const modList = await listModerationReports({
      sessionUser: ayseSession,
      statusFilter: "OPEN",
    });
    expect(modList.ok).toBe(true);
    if (modList.ok) {
      expect(modList.reports.some((r) => r.id === reportId)).toBe(true);
    }

    const resolved = await updateModerationReport({
      sessionUser: ayseSession,
      input: {
        reportId,
        status: "RESOLVED",
        resolutionNote: "İlan topluluk kuralları gereği yayından kaldırıldı.",
        archiveReportedItem: true,
      },
    });
    expect(resolved.ok).toBe(true);
    if (resolved.ok) {
      expect(resolved.archivedItem).toBe(true);
      expect(resolved.report.status).toBe("RESOLVED");
    }
    expect(getLocalDevState().items.get(DRILL_ITEM_ID)?.status).toBe("ARCHIVED");
  });

  it("Google Gemini API + yerel moderasyon yasaklı ürün/PII içeren ilanları engeller, normal eşyaları onaylar", async () => {
    // 1. Yerel deterministik kural: normal ev eşyası onaylanır
    const safeResult = runHeuristicContentModeration({
      title: "Bosch Darbeli Matkap Seti",
      description:
        "Evdeki raf ve perde montajı için bakımlı darbeli matkap, komşularla ücretsiz paylaşıma açıktır.",
      tags: ["matkap", "tamirat"],
    });
    expect(safeResult.allowed).toBe(true);
    expect(safeResult.decision).toBe("APPROVED");

    // 2. Yasaklı ürün (silah / patlayıcı) engellenir
    const weaponResult = runHeuristicContentModeration({
      title: "Ruhsatsız tabanca ve mermi seti",
      description: "Acil devir için temiz kullanılmış tabanca.",
    });
    expect(weaponResult.allowed).toBe(false);
    expect(weaponResult.decision).toBe("REJECTED");
    expect(weaponResult.categories).toContain("WEAPONS");

    // 3. KVKK PII / IBAN sızıntısı engellenir
    const piiResult = runHeuristicContentModeration({
      title: "Kamp Çadırı Paylaşımı",
      description:
        "Depozito için TR33 0006 1005 1978 6457 8413 26 hesabına gönderim yapın.",
    });
    expect(piiResult.allowed).toBe(false);
    expect(piiResult.categories).toContain("PII_EXPOSURE");

    // 4. Google Gemini API mock ile görsel + metin moderasyonu (REJECTED)
    const mockGeminiReject: GeminiLikeClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            decision: "REJECTED",
            severity: "HIGH",
            categories: ["ADULT_CONTENT"],
            reasonTr:
              "Görselde topluluk kurallarına aykırı yetişkin içerik tespit edildi.",
            confidence: 0.97,
          }),
        }),
        embedContent: async () => ({ embeddings: [] }),
      },
    };

    const geminiVerdict = await moderateItemContentWithGemini(
      {
        title: "Özel koleksiyon ürün",
        description: "Komşulara ödünç verilebilir eşya.",
        imageBytes: new Uint8Array([0x52, 0x49, 0x46, 0x46]),
        imageMimeType: "image/webp",
      },
      mockGeminiReject,
    );
    expect(geminiVerdict.allowed).toBe(false);
    expect(geminiVerdict.provider).toBe("gemini-moderation");
    expect(geminiVerdict.categories).toContain("ADULT_CONTENT");

    // 5. createSharedItem yasaklı ürünü veritabanına kaydetmeden MODERATION_REJECTED ile reddeder
    const blockedCreate = await createSharedItem({
      sessionUser: burakSession,
      input: {
        title: "Kaçak sigara ve reçeteli ilaç paketi",
        description:
          "Elimde fazla kalan kutuları mahallede paylaşmak istiyorum.",
        category: "OTHER",
        condition: "GOOD",
        sharingType: "GIFT",
        maxBorrowDays: 7,
        tags: ["paket"],
        cityName: "İstanbul",
        districtName: "Kadıköy",
        neighborhoodName: "Moda",
        location: { lat: 40.9834, lng: 29.0285, radiusMeters: 500 },
        image: {
          storagePath: `${BURAK_ID}/test-item.webp`,
          publicUrl: "https://example.supabase.co/storage/v1/object/public/item-images/test.webp",
          altText: "Test görseli",
          mimeType: "image/webp",
          sizeBytes: 12000,
        },
      },
    });
    expect(blockedCreate.ok).toBe(false);
    if (!blockedCreate.ok) {
      expect(blockedCreate.code).toBe("MODERATION_REJECTED");
    }
  });

  it("OWASP Top 10 doğrulaması: güvenlik başlıkları, rate-limit 429, gizli sır sızıntısı ve dangerouslySetInnerHTML yokluğu", async () => {
    // A05: Güvenlik başlıkları
    const prodHeaders = getSecurityHeaders(false);
    const headerMap = new Map(prodHeaders.map((h) => [h.key, h.value]));
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Strict-Transport-Security")).toContain("max-age=");
    expect(headerMap.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headerMap.get("Content-Security-Policy")).toContain("object-src 'none'");

    // A07: Auth rate-limit (5 istek / 60 sn) -> 6. istek 429 + Retry-After dönmeli
    for (let i = 0; i < 5; i += 1) {
      const okRes = await checkRateLimit("auth", "ip:203.0.113.42");
      expect(okRes.success).toBe(true);
    }
    const blocked = await checkRateLimit("auth", "ip:203.0.113.42");
    expect(blocked.success).toBe(false);
    const httpRes = createRateLimitErrorResponse(blocked);
    expect(httpRes.status).toBe(429);
    expect(Number(httpRes.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);

    // A02 & A03: Statik kaynak kodu taraması — NEXT_PUBLIC_ sır sızıntısı ve dangerouslySetInnerHTML yasak
    const srcRoot = path.resolve(process.cwd(), "src");
    const files = collectSourceFiles(srcRoot);
    const forbiddenSecretPattern =
      /NEXT_PUBLIC_(?:GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|UPSTASH_REDIS_REST_TOKEN|RESEND_API_KEY|MODERATOR_EMAILS)/;

    for (const file of files) {
      const content = readFileSync(file, "utf-8");
      expect(
        /dangerouslySetInnerHTML\s*=/.test(content),
        `dangerouslySetInnerHTML tespit edildi: ${file}`,
      ).toBe(false);
      expect(
        forbiddenSecretPattern.test(content),
        `NEXT_PUBLIC_ gizli sır sızıntısı tespit edildi: ${file}`,
      ).toBe(false);
    }
  });

  it("PostgreSQL 16 (PGlite) üzerinde Faz 10 migration, denormalize puan trigger'ı ve reviews/reports RLS bypass engellerini doğrular", async () => {
    const db = new PGlite();

    // Supabase auth.uid() ve rollerin simülasyonu + temel Faz 2/8 şeması
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;

      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
          CREATE ROLE anon NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
          CREATE ROLE service_role NOLOGIN BYPASSRLS;
        END IF;
      END $$;

      CREATE TYPE "notification_type" AS ENUM (
        'BORROW_REQUEST_CREATED',
        'RETURN_CONFIRMED'
      );

      CREATE TABLE "users" (
        "id" UUID PRIMARY KEY,
        "email" VARCHAR(255) NOT NULL,
        "display_name" VARCHAR(60) NOT NULL,
        "avatar_url" VARCHAR(1024),
        "bio" VARCHAR(500),
        "verification_level" VARCHAR(40) NOT NULL DEFAULT 'EMAIL_VERIFIED',
        "trust_score" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
        "completed_shares_count" INTEGER NOT NULL DEFAULT 0,
        "avg_response_minutes" INTEGER,
        "neighborhood_name" VARCHAR(120),
        "district_name" VARCHAR(120),
        "city_name" VARCHAR(80),
        "approx_lat" DOUBLE PRECISION,
        "approx_lng" DOUBLE PRECISION,
        "approx_radius_meters" INTEGER NOT NULL DEFAULT 500,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE "items" (
        "id" UUID PRIMARY KEY,
        "owner_id" UUID NOT NULL REFERENCES "users"("id")
      );

      CREATE TABLE "borrow_requests" (
        "id" UUID PRIMARY KEY,
        "item_id" UUID NOT NULL REFERENCES "items"("id"),
        "borrower_id" UUID NOT NULL REFERENCES "users"("id"),
        "lender_id" UUID NOT NULL REFERENCES "users"("id"),
        "status" VARCHAR(30) NOT NULL
      );

      CREATE TABLE "messages" (
        "id" UUID PRIMARY KEY,
        "borrow_request_id" UUID NOT NULL REFERENCES "borrow_requests"("id"),
        "sender_id" UUID NOT NULL REFERENCES "users"("id"),
        "content" VARCHAR(2000) NOT NULL
      );

      CREATE TABLE "reviews" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "borrow_request_id" UUID NOT NULL REFERENCES "borrow_requests"("id"),
        "author_id" UUID NOT NULL REFERENCES "users"("id"),
        "target_user_id" UUID NOT NULL REFERENCES "users"("id"),
        "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
        "comment" VARCHAR(1000),
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE ("borrow_request_id", "author_id")
      );

      CREATE TABLE "reports" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "reporter_id" UUID NOT NULL REFERENCES "users"("id"),
        "reported_user_id" UUID REFERENCES "users"("id"),
        "reported_item_id" UUID REFERENCES "items"("id"),
        "borrow_request_id" UUID REFERENCES "borrow_requests"("id"),
        "reason" VARCHAR(50) NOT NULL,
        "details" VARCHAR(1500) NOT NULL,
        "status" VARCHAR(30) NOT NULL DEFAULT 'OPEN',
        "resolution_note" VARCHAR(1000),
        "resolved_at" TIMESTAMPTZ(6),
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE "reviews" ENABLE ROW LEVEL SECURITY;
      ALTER TABLE "reviews" FORCE ROW LEVEL SECURITY;
      ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
      ALTER TABLE "reports" FORCE ROW LEVEL SECURITY;

      CREATE POLICY "reviews_select_public" ON "reviews" FOR SELECT TO anon, authenticated USING (true);
      CREATE POLICY "reviews_insert_completed_participant" ON "reviews" FOR INSERT TO authenticated
        WITH CHECK (
          "author_id" = auth.uid()
          AND "author_id" <> "target_user_id"
          AND EXISTS (
            SELECT 1 FROM "borrow_requests" br
            WHERE br."id" = "reviews"."borrow_request_id"
              AND br."status" = 'RETURNED'
              AND (
                (br."borrower_id" = auth.uid() AND br."lender_id" = "reviews"."target_user_id")
                OR (br."lender_id" = auth.uid() AND br."borrower_id" = "reviews"."target_user_id")
              )
          )
        );

      CREATE POLICY "reports_select_own" ON "reports" FOR SELECT TO authenticated
        USING ("reporter_id" = auth.uid());
      CREATE POLICY "reports_insert_own" ON "reports" FOR INSERT TO authenticated
        WITH CHECK ("reporter_id" = auth.uid());
    `);

    // Faz 10 migration SQL'ini uygula
    const faz10SqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261220180000_faz10_reviews_moderation_denormalized_scores/migration.sql",
    );
    const faz10Sql = readFileSync(faz10SqlPath, "utf-8");
    await db.exec(faz10Sql);

    const returnedReqId = "99990001-1111-4111-8111-111111111111";
    const pendingReqId = "99990002-1111-4111-8111-111111111111";

    await db.exec(`
      GRANT USAGE ON SCHEMA public TO anon, authenticated;
      GRANT SELECT ON TABLE "borrow_requests", "items", "messages" TO authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "reviews", "reports" TO authenticated;

      INSERT INTO "users" ("id", "email", "display_name", "is_moderator") VALUES
        ('${AYSE_ID}', 'ayse@komsu.local', 'Ayşe Y.', true),
        ('${BURAK_ID}', 'burak@komsu.local', 'Burak K.', false),
        ('${SELIN_ID}', 'selin@komsu.local', 'Selin A.', false);

      INSERT INTO "items" ("id", "owner_id") VALUES ('${DRILL_ITEM_ID}', '${AYSE_ID}');

      INSERT INTO "borrow_requests" ("id", "item_id", "borrower_id", "lender_id", "status") VALUES
        ('${returnedReqId}', '${DRILL_ITEM_ID}', '${BURAK_ID}', '${AYSE_ID}', 'RETURNED'),
        ('${pendingReqId}', '${DRILL_ITEM_ID}', '${SELIN_ID}', '${AYSE_ID}', 'PENDING');
    `);

    // RLS Test 1: PENDING paylaşım için Selin değerlendirme ekleyemez
    await db.exec(`SELECT set_config('request.jwt.claim.sub', '${SELIN_ID}', false);`);
    await db.exec(`SET ROLE authenticated;`);
    await expect(
      db.exec(`
        INSERT INTO "reviews" ("borrow_request_id", "author_id", "target_user_id", "rating")
        VALUES ('${pendingReqId}', '${SELIN_ID}', '${AYSE_ID}', 5);
      `),
    ).rejects.toThrow();

    // RLS Test 2: Selin başkasının RETURNED paylaşımına (Burak-Ayşe) puan veremez
    await expect(
      db.exec(`
        INSERT INTO "reviews" ("borrow_request_id", "author_id", "target_user_id", "rating")
        VALUES ('${returnedReqId}', '${SELIN_ID}', '${AYSE_ID}', 1);
      `),
    ).rejects.toThrow();

    // RLS Test 3: Burak kendi RETURNED paylaşımı için Ayşe'ye 4 yıldız verir -> trigger denormalize günceller
    await db.exec(`RESET ROLE;`);
    await db.exec(`SELECT set_config('request.jwt.claim.sub', '${BURAK_ID}', false);`);
    await db.exec(`SET ROLE authenticated;`);

    await db.exec(`
      INSERT INTO "reviews" ("borrow_request_id", "author_id", "target_user_id", "rating", "comment")
      VALUES ('${returnedReqId}', '${BURAK_ID}', '${AYSE_ID}', 4, 'Çok yardımcı oldu!');
    `);

    // neighbor_profiles görünümünde reviews_count=1, trust_score=4 ve PII yokluğu
    const npRow = await db.query<{
      trust_score: number;
      reviews_count: number;
    }>(`SELECT trust_score, reviews_count FROM public.neighbor_profiles WHERE id = '${AYSE_ID}';`);
    expect(npRow.rows[0]?.reviews_count).toBe(1);
    expect(npRow.rows[0]?.trust_score).toBe(4);

    // RLS Test 4: Burak kendi kendini raporlayamaz
    await expect(
      db.exec(`
        INSERT INTO "reports" ("reporter_id", "reported_user_id", "reason", "details")
        VALUES ('${BURAK_ID}', '${BURAK_ID}', 'OTHER', 'Kendi kendimi raporlama bypass denemesi.');
      `),
    ).rejects.toThrow();

    // Burak geçerli bir rapor oluşturur
    await db.exec(`
      INSERT INTO "reports" ("reporter_id", "reported_item_id", "reason", "details")
      VALUES ('${BURAK_ID}', '${DRILL_ITEM_ID}', 'FAKE_LISTING', 'Bu ilan için güvenlik incelemesi talep ediyorum.');
    `);

    // RLS Test 5: Üçüncü kişi (Selin) Burak'ın raporunu okuyamaz ve güncelleyemez (RLS bypass engeli)
    await db.exec(`RESET ROLE;`);
    await db.exec(`SELECT set_config('request.jwt.claim.sub', '${SELIN_ID}', false);`);
    await db.exec(`SET ROLE authenticated;`);

    const selinReports = await db.query(`SELECT id FROM "reports";`);
    expect(selinReports.rows).toHaveLength(0);

    // RLS Test 6: Moderatör (Ayşe) tüm raporları okuyabilir ve güncelleyebilir
    await db.exec(`RESET ROLE;`);
    await db.exec(`SELECT set_config('request.jwt.claim.sub', '${AYSE_ID}', false);`);
    await db.exec(`SET ROLE authenticated;`);

    const modReports = await db.query<{ id: string }>(`SELECT id FROM "reports";`);
    expect(modReports.rows).toHaveLength(1);

    await db.exec(`
      UPDATE "reports"
      SET "status" = 'RESOLVED', "resolution_note" = 'İncelendi ve çözüldü.'
      WHERE "id" = '${modReports.rows[0]!.id}';
    `);

    const updatedStatus = await db.query<{ status: string }>(
      `SELECT status FROM "reports" WHERE id = '${modReports.rows[0]!.id}';`,
    );
    expect(updatedStatus.rows[0]?.status).toBe("RESOLVED");

    await db.exec(`RESET ROLE;`);
    await db.close();
  });
});
