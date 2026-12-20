import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { NextRequest } from "next/server";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const cookieJar = new Map<
  string,
  { name: string; value: string; options?: Record<string, unknown> }
>();

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      "x-forwarded-for": "198.51.100.55",
    }),
  cookies: async () => ({
    get: (name: string) => {
      const entry = cookieJar.get(name);
      return entry ? { name: entry.name, value: entry.value } : undefined;
    },
    getAll: () =>
      Array.from(cookieJar.values()).map((c) => ({
        name: c.name,
        value: c.value,
      })),
    set: (name: string, value: string, options?: Record<string, unknown>) => {
      if (options?.maxAge === 0 || value === "") {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, { name, value, options });
      }
    },
  }),
}));

import { signInWithEmailPayload } from "@/app/actions/auth-actions";
import {
  deleteItemAction,
  publishItemAction,
  toggleItemAvailabilityAction,
  updateItemAction,
} from "@/app/actions/item-actions";
import { POST as analyzeItemAiRoute } from "@/app/api/ai/analyze-item/route";
import { POST as uploadItemImageRoute } from "@/app/api/items/upload-image/route";
import { generateItemEmbedding768 } from "@/lib/ai/gemini-item-service";
import {
  getLocalDevState,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import { getPublicItemDetailById } from "@/lib/items/item-service";
import {
  getOwnProfileDashboardData,
  getPublicNeighborProfilePageData,
} from "@/lib/profile/profile-service";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { resetInMemoryRateLimitsForTest } from "@/lib/ratelimit";
import { updateSessionAndGuardRoutes } from "@/lib/supabase/middleware";

const FAZ2_MIGRATION_PATH = path.resolve(
  __dirname,
  "../../prisma/migrations/20261214000000_init_faz2_schema_postgis_pgvector_rls/migration.sql",
);
const FAZ3_MIGRATION_PATH = path.resolve(
  __dirname,
  "../../prisma/migrations/20261214150000_faz3_auth_onboarding_kvkk_trust/migration.sql",
);
const FAZ5_MIGRATION_PATH = path.resolve(
  __dirname,
  "../../prisma/migrations/20261216110000_faz5_storage_item_images_policies/migration.sql",
);

const AYSE_ID = "11111111-1111-4111-8111-111111111111";
const BURAK_ID = "22222222-2222-4222-8222-222222222222";

function createTestWebpFile(name = "bosch-matkap.webp"): File {
  const buf = new Uint8Array(36);
  buf.set([0x52, 0x49, 0x46, 0x46, 0x1c, 0x00, 0x00, 0x00], 0);
  buf.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58], 8);
  buf[24] = 0x1f; // 800px
  buf[25] = 0x03;
  buf[27] = 0x57; // 600px
  buf[28] = 0x02;
  return new File([buf], name, { type: "image/webp" });
}

describe("Faz 5 — Fotoğraf Yükleme, AI Rate Limit, 3 Adımlı İlan Yayınlama, Düzenleme, Duraklatma ve Silme Akışı", () => {
  beforeEach(() => {
    cookieJar.clear();
    resetLocalDevStateForTest();
    resetInMemoryRateLimitsForTest();
  });

  it("anonim erişimi engeller, kullanıcı bazlı AI rate limit uygular ve ilan yaşam döngüsünü IDOR korumalı doğrular", async () => {
    // 1. Korumalı /ilan/ekle ve /ilan/[id]/duzenle rotaları anonim kullanıcıyı girişe yönlendirir
    const anonWizardRes = await updateSessionAndGuardRoutes(
      new NextRequest("http://localhost:3000/ilan/ekle"),
    );
    expect(anonWizardRes.status).toBe(307);
    expect(anonWizardRes.headers.get("location")).toBe(
      "http://localhost:3000/giris?next=%2Filan%2Fekle",
    );

    const anonUploadRes = await uploadItemImageRoute(
      new NextRequest("http://localhost:3000/api/items/upload-image", {
        method: "POST",
      }),
    );
    expect(anonUploadRes.status).toBe(401);

    // 2. Ayşe giriş yapar ve WebP fotoğraf yükler
    const loginAyse = await signInWithEmailPayload({
      email: "ayse@komsu.local",
      password: "Komsu2026!",
    });
    expect(loginAyse.ok).toBe(true);

    // Sahte içerikli dosya sunucu tarafında 415 ile reddedilir
    const badForm = new FormData();
    badForm.append(
      "file",
      new File(["<svg onload=alert(1)>"], "sahte.webp", {
        type: "image/webp",
      }),
    );
    const badUploadRes = await uploadItemImageRoute(
      new NextRequest("http://localhost:3000/api/items/upload-image", {
        method: "POST",
        body: badForm,
      }),
    );
    expect(badUploadRes.status).toBe(415);

    // Geçerli WebP görsel yüklenir
    const validFile = createTestWebpFile("bosch-matkap.webp");
    const uploadForm = new FormData();
    uploadForm.append("file", validFile);
    uploadForm.append("altText", "Bosch darbeli matkap fotoğrafı");

    const uploadRes = await uploadItemImageRoute(
      new NextRequest("http://localhost:3000/api/items/upload-image", {
        method: "POST",
        body: uploadForm,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const uploadBody = (await uploadRes.json()) as {
      ok: boolean;
      image: {
        storagePath: string;
        publicUrl: string;
        altText: string;
        mimeType: "image/webp";
        sizeBytes: number;
        width: number | null;
        height: number | null;
      };
    };
    expect(uploadBody.ok).toBe(true);
    expect(uploadBody.image.storagePath.startsWith(`${AYSE_ID}/`)).toBe(true);

    // 3. AI görsel analizi çalışır ve dakikada 10 istek sonrası 429 Rate Limit döndürür
    let firstSuggestionTitle = "";
    for (let i = 0; i < 10; i += 1) {
      const aiForm = new FormData();
      aiForm.append("file", createTestWebpFile("bosch-matkap.webp"));
      const aiRes = await analyzeItemAiRoute(
        new NextRequest("http://localhost:3000/api/ai/analyze-item", {
          method: "POST",
          body: aiForm,
        }),
      );
      expect(aiRes.status).toBe(200);
      if (i === 0) {
        const aiData = (await aiRes.json()) as {
          suggestion: { title: string; category: string };
        };
        firstSuggestionTitle = aiData.suggestion.title;
        expect(aiData.suggestion.category).toBe("TOOLS");
      }
    }

    const eleventhForm = new FormData();
    eleventhForm.append("file", createTestWebpFile("bosch-matkap.webp"));
    const rateLimitedAiRes = await analyzeItemAiRoute(
      new NextRequest("http://localhost:3000/api/ai/analyze-item", {
        method: "POST",
        body: eleventhForm,
      }),
    );
    expect(rateLimitedAiRes.status).toBe(429);
    expect(rateLimitedAiRes.headers.get("Retry-After")).toBeTruthy();

    // 4. Açık sokak/daire adresi içeren ilan girişimi reddedilir
    const streetLeakAttempt = await publishItemAction({
      title: firstSuggestionTitle,
      category: "TOOLS",
      condition: "LIKE_NEW",
      description:
        "Raf ve perde montajı için çantalı darbeli matkap ve uç seti.",
      tags: ["matkap", "tamirat"],
      image: uploadBody.image,
      sharingType: "BORROW",
      maxBorrowDays: 5,
      depositNote: "Moda Caddesi No: 18 Daire: 4 kapısından teslim",
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Caferağa",
      location: { lat: 40.988123, lng: 29.026891, radiusMeters: 500 },
    });
    expect(streetLeakAttempt.ok).toBe(false);

    // 5. Geçerli 3 adımlı ilan yayınlanır; 768 boyutlu embedding üretilir ve koordinatlar gizli tutulur
    const rawLat = 40.9881765;
    const rawLng = 29.0269432;
    const publishRes = await publishItemAction({
      title: firstSuggestionTitle || "Darbeli Matkap ve Uç Seti",
      category: "TOOLS",
      condition: "LIKE_NEW",
      description:
        "Raf ve perde montajı için tüm uçlarıyla birlikte çantalı darbeli matkap.",
      tags: ["matkap", "tamirat", "montaj"],
      image: uploadBody.image,
      sharingType: "BORROW",
      maxBorrowDays: 5,
      depositNote: "Akşam 18:30 sonrası mahalle meydanında teslim edebilirim.",
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Caferağa",
      location: { lat: rawLat, lng: rawLng, radiusMeters: 500 },
      aiConfidence: 0.86,
    });

    expect(publishRes.ok).toBe(true);
    expect(publishRes.itemId).toBeTruthy();
    const createdItemId = publishRes.itemId!;

    const storedRecord = getLocalDevState().items.get(createdItemId);
    expect(storedRecord?.embedding).toHaveLength(768);
    expect(storedRecord?.approxLat).not.toBe(rawLat);
    expect(storedRecord?.approxLng).not.toBe(rawLng);

    const publicDetail = await getPublicItemDetailById(createdItemId);
    expect(publicDetail).not.toBeNull();
    expect(publicDetail).not.toHaveProperty("approxLat");
    expect(publicDetail).not.toHaveProperty("approxLng");
    expect(publicDetail?.owner).not.toHaveProperty("email");
    expect(publicDetail?.owner).not.toHaveProperty("fullName");
    expect(publicDetail?.neighborhoodLabel).toContain("~500m");

    // 6. Ayşe kendi ilanını günceller
    const editRes = await updateItemAction({
      itemId: createdItemId,
      title: "Bosch Profesyonel Darbeli Matkap (Güncel)",
      category: "TOOLS",
      condition: "GOOD",
      description:
        "Ahşap, metal ve beton uçlarıyla birlikte güncellenmiş matkap ilanı.",
      tags: ["matkap", "bosch", "montaj"],
      image: uploadBody.image,
      sharingType: "BOTH",
      maxBorrowDays: 7,
      depositNote: "Hafta sonu teslim uygun.",
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Caferağa",
      location: { lat: rawLat, lng: rawLng, radiusMeters: 500 },
    });
    expect(editRes.ok).toBe(true);

    // 7. IDOR Kontrolü: Burak giriş yapıp Ayşe'nin ilanını düzenleyemez, duraklatamaz ve silemez
    const loginBurak = await signInWithEmailPayload({
      email: "burak@komsu.local",
      password: "Komsu2026!",
    });
    expect(loginBurak.ok).toBe(true);

    const burakHijackEdit = await updateItemAction({
      itemId: createdItemId,
      title: "Yetkisiz Değişiklik",
      category: "OTHER",
      condition: "FAIR",
      description: "Başkasının ilanını değiştirme denemesi.",
      tags: ["etiket"],
      sharingType: "GIFT",
      maxBorrowDays: 1,
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Moda",
      location: { lat: 40.98, lng: 29.02, radiusMeters: 500 },
    });
    expect(burakHijackEdit.ok).toBe(false);

    const burakHijackPause = await toggleItemAvailabilityAction({
      itemId: createdItemId,
      nextStatus: "PAUSED",
    });
    expect(burakHijackPause.ok).toBe(false);

    const burakHijackDelete = await deleteItemAction({ itemId: createdItemId });
    expect(burakHijackDelete.ok).toBe(false);

    // 8. Ayşe tekrar giriş yapar, ilanını geçici olarak "Paylaşıma Kapalı" (PAUSED) yapar
    await signInWithEmailPayload({
      email: "ayse@komsu.local",
      password: "Komsu2026!",
    });

    // Ödünçte (BORROWED) olan merdiven ilanı iade tamamlanmadan duraklatılamaz ve silinemez
    const borrowedLadderId = "aaaaaaaa-2222-4222-8222-222222222222";
    const pauseBorrowedRes = await toggleItemAvailabilityAction({
      itemId: borrowedLadderId,
      nextStatus: "PAUSED",
    });
    expect(pauseBorrowedRes.ok).toBe(false);

    const pauseRes = await toggleItemAvailabilityAction({
      itemId: createdItemId,
      nextStatus: "PAUSED",
    });
    expect(pauseRes.ok).toBe(true);
    expect(pauseRes.status).toBe("PAUSED");

    // Duraklatılan ilan sahibine görünür, diğer komşulara (Burak / anonim) görünmez
    const ownerViewWhilePaused = await getPublicItemDetailById(
      createdItemId,
      AYSE_ID,
    );
    expect(ownerViewWhilePaused?.status).toBe("PAUSED");

    const neighborViewWhilePaused = await getPublicItemDetailById(
      createdItemId,
      BURAK_ID,
    );
    expect(neighborViewWhilePaused).toBeNull();

    const publicNeighborProfile =
      await getPublicNeighborProfilePageData(AYSE_ID);
    expect(
      publicNeighborProfile?.sharedItems.some((i) => i.id === createdItemId),
    ).toBe(false);

    const ayseSession = await getCurrentSessionUser();
    const ownDashboard = await getOwnProfileDashboardData(ayseSession!);
    expect(
      ownDashboard?.sharedItems.some(
        (i) => i.id === createdItemId && i.status === "PAUSED",
      ),
    ).toBe(true);

    // Tekrar "Müsait" (AVAILABLE) durumuna açılır ve ardından silinir
    const resumeRes = await toggleItemAvailabilityAction({
      itemId: createdItemId,
      nextStatus: "AVAILABLE",
    });
    expect(resumeRes.ok).toBe(true);
    expect(
      (await getPublicItemDetailById(createdItemId, BURAK_ID))?.status,
    ).toBe("AVAILABLE");

    const deleteRes = await deleteItemAction({ itemId: createdItemId });
    expect(deleteRes.ok).toBe(true);
    expect(await getPublicItemDetailById(createdItemId, AYSE_ID)).toBeNull();
  });
});

describe("Faz 5 — PostgreSQL 16 (PGlite + pgvector) Storage Path Koruması ve Embedding RLS Sorgusu", () => {
  let db: PGlite;

  beforeAll(async () => {
    db = new PGlite({
      extensions: { vector },
    });
    await db.waitReady;

    await db.exec(`
      CREATE DOMAIN geography AS point;
      CREATE OR REPLACE FUNCTION ST_MakePoint(lng double precision, lat double precision)
      RETURNS point LANGUAGE sql IMMUTABLE AS $$ SELECT point(lng, lat); $$;
      CREATE OR REPLACE FUNCTION ST_SetSRID(pt point, srid integer)
      RETURNS point LANGUAGE sql IMMUTABLE AS $$ SELECT pt; $$;
      CREATE OR REPLACE FUNCTION ST_DWithin(a point, b point, radius_meters double precision)
      RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
        SELECT (a <-> b) <= (radius_meters / 111320.0);
      $$;
    `);

    const faz2Sql = fs
      .readFileSync(FAZ2_MIGRATION_PATH, "utf8")
      .replace(/CREATE EXTENSION IF NOT EXISTS "pgcrypto";/g, "")
      .replace(/CREATE EXTENSION IF NOT EXISTS "postgis";/g, "")
      .replace(/geography\(Point,\s*4326\)/g, "geography");
    const faz3Sql = fs.readFileSync(FAZ3_MIGRATION_PATH, "utf8");
    const faz5Sql = fs.readFileSync(FAZ5_MIGRATION_PATH, "utf8");

    await db.exec(faz2Sql);
    await db.exec(faz3Sql);
    await db.exec(faz5Sql);
  });

  afterAll(async () => {
    await db.close();
  });

  it("is_valid_item_storage_path fonksiyonu ile klasör sahipliğini ve set_item_embedding ile pgvector RLS korumasını doğrular", async () => {
    const validCheck = await db.query<{ ok: boolean }>(
      `SELECT public.is_valid_item_storage_path($1::uuid, $2) AS ok;`,
      [AYSE_ID, `${AYSE_ID}/a1b2c3d4-1111-4111-8111-222222222222.webp`],
    );
    expect(validCheck.rows[0]?.ok).toBe(true);

    const wrongOwnerCheck = await db.query<{ ok: boolean }>(
      `SELECT public.is_valid_item_storage_path($1::uuid, $2) AS ok;`,
      [BURAK_ID, `${AYSE_ID}/a1b2c3d4-1111-4111-8111-222222222222.webp`],
    );
    expect(wrongOwnerCheck.rows[0]?.ok).toBe(false);

    const traversalCheck = await db.query<{ ok: boolean }>(
      `SELECT public.is_valid_item_storage_path($1::uuid, $2) AS ok;`,
      [AYSE_ID, `${AYSE_ID}/../secret.webp`],
    );
    expect(traversalCheck.rows[0]?.ok).toBe(false);

    // Kullanıcıları ve iki eşya ilanını oluştur, ardından gerçek 768 boyutlu semantik vektörlerle pgvector sorgusu çalıştır
    await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [
        AYSE_ID,
      ]);
      await tx.query(
        `INSERT INTO users (id, email, full_name, display_name) VALUES ($1, 'ayse@pg.test', 'Ayşe Yılmaz', 'Ayşe Y.');`,
        [AYSE_ID],
      );
    });

    await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [
        BURAK_ID,
      ]);
      await tx.query(
        `INSERT INTO users (id, email, full_name, display_name) VALUES ($1, 'burak@pg.test', 'Burak Kaya', 'Burak K.');`,
        [BURAK_ID],
      );
    });

    const drillEmb = await generateItemEmbedding768(
      {
        title: "Bosch Darbeli Matkap",
        description: "Duvar delme ve raf montajı için darbeli matkap",
        category: "TOOLS",
        tags: ["matkap", "tamirat", "montaj"],
      },
      null,
    );
    const tentEmb = await generateItemEmbedding768(
      {
        title: "Su Geçirmez Kamp Çadırı",
        description: "Doğa yürüyüşü ve hafta sonu kampı için 3 kişilik çadır",
        category: "CAMPING",
        tags: ["kamp", "cadir", "outdoor"],
      },
      null,
    );

    let drillItemId = "";
    await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [
        AYSE_ID,
      ]);
      const insertedDrill = await tx.query<{ id: string }>(
        `INSERT INTO items (owner_id, title, description, category, approx_lat, approx_lng)
         VALUES ($1, 'Bosch Darbeli Matkap', 'Duvar delme ve raf montajı için darbeli matkap', 'TOOLS', 40.9885, 29.0265)
         RETURNING id;`,
        [AYSE_ID],
      );
      drillItemId = insertedDrill.rows[0]!.id;

      const updatedByOwner = await tx.query<{ ok: boolean }>(
        `SELECT public.set_item_embedding($1::uuid, $2::vector) AS ok;`,
        [drillItemId, drillEmb.pgVectorLiteral],
      );
      expect(updatedByOwner.rows[0]?.ok).toBe(true);

      const insertedTent = await tx.query<{ id: string }>(
        `INSERT INTO items (owner_id, title, description, category, approx_lat, approx_lng, embedding)
         VALUES ($1, 'Su Geçirmez Kamp Çadırı', 'Doğa yürüyüşü ve kamp çadırı', 'CAMPING', 40.9885, 29.0265, $2::vector)
         RETURNING id;`,
        [AYSE_ID, tentEmb.pgVectorLiteral],
      );
      expect(insertedTent.rows[0]?.id).toBeTruthy();
    });

    // Burak Ayşe'nin ilanının embedding vektörünü değiştiremez (RLS engeller -> false)
    await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [
        BURAK_ID,
      ]);
      const hijackRes = await tx.query<{ ok: boolean }>(
        `SELECT public.set_item_embedding($1::uuid, $2::vector) AS ok;`,
        [drillItemId, tentEmb.pgVectorLiteral],
      );
      expect(hijackRes.rows[0]?.ok).toBe(false);
    });

    // Semantik arama sorgusu: "duvar montaj matkabı" vektörü en yakın sonuç olarak matkabı döndürür
    const queryEmb = await generateItemEmbedding768(
      {
        title: "Duvar montaj matkabı",
        description: "Perde ve raf takmak için tamirat matkabı arıyorum",
        category: "TOOLS",
        tags: ["matkap", "montaj"],
      },
      null,
    );

    const nearest = await db.query<{ title: string }>(
      `SELECT title
       FROM items
       WHERE status = 'AVAILABLE' AND embedding IS NOT NULL
       ORDER BY embedding <=> $1::vector ASC
       LIMIT 2;`,
      [queryEmb.pgVectorLiteral],
    );

    expect(nearest.rows[0]?.title).toBe("Bosch Darbeli Matkap");
  });
});
