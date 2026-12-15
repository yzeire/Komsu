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

// Next.js App Router request-scoped headers() & cookies() taklidi (uçtan uca Server Action & Route Handler testi için)
const cookieJar = new Map<
  string,
  { name: string; value: string; options?: Record<string, unknown> }
>();
const lastCookieSetCalls: Array<{
  name: string;
  value: string;
  options?: Record<string, unknown>;
}> = [];

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      "x-forwarded-for": "198.51.100.25",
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
      lastCookieSetCalls.push({ name, value, options });
      if (options?.maxAge === 0 || value === "") {
        cookieJar.delete(name);
      } else {
        cookieJar.set(name, { name, value, options });
      }
    },
  }),
}));

import {
  signInWithEmailPayload,
  signOutAction,
  signUpWithEmailPayload,
} from "@/app/actions/auth-actions";
import {
  completeOnboardingAction,
  deleteOwnAccountAction,
  updateProfileAction,
} from "@/app/actions/profile-actions";
import { GET as exportKvkkRoute } from "@/app/api/account/export/route";
import { GET as authCallbackRoute } from "@/app/api/auth/callback/route";
import {
  findLocalUserByEmail,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  getOwnProfileDashboardData,
  getPublicNeighborProfilePageData,
} from "@/lib/profile/profile-service";
import { resetInMemoryRateLimitsForTest } from "@/lib/ratelimit";
import { LOCAL_AUTH_COOKIE_NAME } from "@/lib/supabase/cookies";

const FAZ2_MIGRATION_PATH = path.resolve(
  __dirname,
  "../../prisma/migrations/20261214000000_init_faz2_schema_postgis_pgvector_rls/migration.sql",
);
const FAZ3_MIGRATION_PATH = path.resolve(
  __dirname,
  "../../prisma/migrations/20261214150000_faz3_auth_onboarding_kvkk_trust/migration.sql",
);

describe("Faz 3 — Kayıt, E-posta Doğrulama, 2 Adımlı Onboarding, Profil Güncelleme, KVKK Dışa Aktarma, Çıkış ve Hesap Silme Uçtan Uca Akışı", () => {
  beforeEach(() => {
    cookieJar.clear();
    lastCookieSetCalls.length = 0;
    resetLocalDevStateForTest();
    resetInMemoryRateLimitsForTest();
  });

  it("kayıt -> e-posta doğrulama -> onboarding -> profil güncelleme -> KVKK veri indirme -> çıkış -> tekrar giriş -> hesap silme akışını uçtan uca doğrular", async () => {
    // 0. Anonim kullanıcı KVKK veri dışa aktarma uç noktasına erişemez (401)
    const unauthExportRes = await exportKvkkRoute(
      new NextRequest("http://localhost:3000/api/account/export"),
    );
    expect(unauthExportRes.status).toBe(401);

    // 1. Yeni komşu kaydı (KVKK aydınlatma ve açık rıza onaylarıyla)
    const signUpRes = await signUpWithEmailPayload({
      fullName: "Mert Yılmaz",
      displayName: "Mert Y.",
      email: "mert@mahalle.test",
      password: "KomsuGuvenli2026",
      kvkkAccepted: true,
      explicitConsent: true,
    });

    expect(signUpRes.ok).toBe(true);
    expect(signUpRes.redirectTo).toContain("/eposta-dogrulama");
    expect(signUpRes.devVerificationUrl).toBeTruthy();

    // Doğrulama öncesi şifreyle giriş denemesi e-posta doğrulamasına yönlendirir
    const preVerifyLogin = await signInWithEmailPayload({
      email: "mert@mahalle.test",
      password: "KomsuGuvenli2026",
    });
    expect(preVerifyLogin.ok).toBe(false);
    expect(preVerifyLogin.redirectTo).toContain("/eposta-dogrulama");

    // 2. E-posta doğrulama geri dönüşü (/api/auth/callback) -> HttpOnly çerez yazar ve /onboarding'e yönlendirir
    const callbackReq = new NextRequest(
      `http://localhost:3000${signUpRes.devVerificationUrl}`,
    );
    const callbackRes = await authCallbackRoute(callbackReq);
    expect(callbackRes.status).toBe(307);
    expect(callbackRes.headers.get("location")).toBe(
      "http://localhost:3000/onboarding",
    );

    const setCookieCall = lastCookieSetCalls.find(
      (c) => c.name === LOCAL_AUTH_COOKIE_NAME,
    );
    expect(setCookieCall?.options?.httpOnly).toBe(true);

    const sessionAfterVerify = await getCurrentSessionUser();
    expect(sessionAfterVerify?.email).toBe("mert@mahalle.test");
    expect(sessionAfterVerify?.emailVerified).toBe(true);
    expect(sessionAfterVerify?.onboardingCompleted).toBe(false);

    // 3. 2 Adımlı Onboarding tamamlama (~500m koordinat bulanıklaştırma ile)
    const exactHomeCoords = { lat: 40.9883456, lng: 29.0271234 };
    const onboardingRes = await completeOnboardingAction({
      fullName: "Mert Yılmaz",
      displayName: "Mert Y.",
      bio: "Balkon bahçeciliği ve kamp ekipmanlarımı paylaşabilirim.",
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Caferağa",
      location: {
        lat: exactHomeCoords.lat,
        lng: exactHomeCoords.lng,
        radiusMeters: 500,
      },
    });

    expect(onboardingRes.ok).toBe(true);
    expect(onboardingRes.redirectTo).toBe("/profil");

    const storedRecord = findLocalUserByEmail("mert@mahalle.test");
    expect(storedRecord?.verificationLevel).toBe("NEIGHBORHOOD_VERIFIED");
    expect(storedRecord?.approxLat).not.toBe(exactHomeCoords.lat);
    expect(storedRecord?.approxLng).not.toBe(exactHomeCoords.lng);
    expect(storedRecord?.approxRadiusMeters).toBe(500);

    // 4. Profil Güncelleme (açık sokak adresi reddedilir, geçerli mahalle güncellenir)
    const rejectedStreetUpdate = await updateProfileAction({
      fullName: "Mert Yılmaz",
      displayName: "Mert Y.",
      bio: "Yeni tanıtım",
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Moda Caddesi No: 15 Daire: 2",
      location: { lat: 40.9834, lng: 29.0285, radiusMeters: 750 },
    });
    expect(rejectedStreetUpdate.ok).toBe(false);

    const validProfileUpdate = await updateProfileAction({
      fullName: "Mert Yılmaz",
      displayName: "Mert Y. (Moda)",
      bio: "Kamp ocağı ve uyku tulumu ödünç verebilirim.",
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Moda",
      location: { lat: 40.9834, lng: 29.0285, radiusMeters: 750 },
    });
    expect(validProfileUpdate.ok).toBe(true);

    // Herkese açık profil görünümünde PII ve koordinat sızıntısı olmadığını doğrula
    const publicData = await getPublicNeighborProfilePageData(storedRecord!.id);
    expect(publicData?.publicProfile.displayName).toBe("Mert Y. (Moda)");
    expect(publicData?.publicProfile.neighborhoodLabel).toContain(
      "Moda Mah., Kadıköy, İstanbul • ~750m",
    );
    expect(
      publicData?.publicProfile.trustBadges.some(
        (b) => b.label === "Doğrulanmış Komşu",
      ),
    ).toBe(true);
    expect(publicData?.publicProfile).not.toHaveProperty("email");
    expect(publicData?.publicProfile).not.toHaveProperty("approxLat");

    // 5. KVKK Kişisel Veri Dışa Aktarma (JSON İndirme)
    const exportRes = await exportKvkkRoute(
      new NextRequest("http://localhost:3000/api/account/export"),
    );
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers.get("Content-Disposition")).toContain(
      'attachment; filename="komsu-kvkk-veri-aktarimi-',
    );
    const exportedJson = (await exportRes.json()) as {
      account: {
        email: string;
        consents: {
          kvkkAcceptedAt: string | null;
          explicitConsentAt: string | null;
        };
      };
    };
    expect(exportedJson.account.email).toBe("mert@mahalle.test");
    expect(exportedJson.account.consents.kvkkAcceptedAt).toBeTruthy();
    expect(exportedJson.account.consents.explicitConsentAt).toBeTruthy();

    // 6. Çıkış Yap (signOutAction redirect fırlatır ve çerezi siler)
    await expect(signOutAction()).rejects.toThrow(/NEXT_REDIRECT/);
    expect(await getCurrentSessionUser()).toBeNull();

    // 7. Tekrar Giriş Yap
    const reloginRes = await signInWithEmailPayload({
      email: "mert@mahalle.test",
      password: "KomsuGuvenli2026",
      next: "/profil",
    });
    expect(reloginRes.ok).toBe(true);
    expect(reloginRes.redirectTo).toBe("/profil");

    const activeUser = await getCurrentSessionUser();
    expect(activeUser?.id).toBe(storedRecord!.id);
    const ownDashboard = await getOwnProfileDashboardData(activeUser!);
    expect(ownDashboard?.privateMeta.email).toBe("mert@mahalle.test");

    // 8. KVKK Hesap Silme
    const deleteRes = await deleteOwnAccountAction({
      confirmationText: "HESABIMI SIL",
      acknowledgeIrreversible: true,
    });
    expect(deleteRes.ok).toBe(true);
    expect(findLocalUserByEmail("mert@mahalle.test")).toBeNull();
    expect(await getCurrentSessionUser()).toBeNull();
  });
});

describe("Faz 3 — PostgreSQL 16 (PGlite) Migration, Auth Trigger, KVKK Sütunları ve neighbor_profiles Görünümü", () => {
  let db: PGlite;

  beforeAll(async () => {
    const faz2Sql = fs.readFileSync(FAZ2_MIGRATION_PATH, "utf8");
    const faz3Sql = fs.readFileSync(FAZ3_MIGRATION_PATH, "utf8");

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
    `);

    const executableFaz2 = faz2Sql
      .replace(/CREATE EXTENSION IF NOT EXISTS "pgcrypto";/g, "")
      .replace(/CREATE EXTENSION IF NOT EXISTS "postgis";/g, "")
      .replace(/geography\(Point,\s*4326\)/g, "geography");

    await db.exec(executableFaz2);

    // Supabase auth.users tablosunu simüle et ki Faz 3 trigger'ı da gerçek PG16 üzerinde bağlansın
    await db.exec(`
      CREATE TABLE auth.users (
        id UUID PRIMARY KEY,
        email VARCHAR(255) NOT NULL,
        email_confirmed_at TIMESTAMPTZ(6),
        raw_user_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb
      );
    `);

    await db.exec(faz3Sql);
  });

  afterAll(async () => {
    await db.close();
  });

  it("auth.users kaydını otomatik public.users tablosuna senkronize eder ve neighbor_profiles görünümünde PII gizliliğini korur", async () => {
    const userId = "44444444-4444-4444-8444-444444444444";

    await db.query(
      `INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
       VALUES ($1, 'elif@komsu.test', CURRENT_TIMESTAMP, $2::jsonb);`,
      [
        userId,
        JSON.stringify({
          full_name: "Elif Şahin",
          display_name: "Elif Ş.",
          kvkk_accepted: "true",
          explicit_consent: "true",
        }),
      ],
    );

    // public.users satırının otomatik oluştuğunu ve KVKK zaman damgalarının dolduğunu doğrula
    const syncedUser = await db.query<{
      id: string;
      verification_level: string;
      kvkk_accepted_at: string | null;
      explicit_consent_at: string | null;
      kvkk_policy_version: string;
    }>(
      `SELECT id, verification_level, kvkk_accepted_at, explicit_consent_at, kvkk_policy_version
       FROM public.users WHERE id = $1;`,
      [userId],
    );

    expect(syncedUser.rows).toHaveLength(1);
    expect(syncedUser.rows[0]?.verification_level).toBe("EMAIL_VERIFIED");
    expect(syncedUser.rows[0]?.kvkk_accepted_at).toBeTruthy();
    expect(syncedUser.rows[0]?.explicit_consent_at).toBeTruthy();
    expect(syncedUser.rows[0]?.kvkk_policy_version).toBe("2026.1");

    // Hızlı yanıt süresi ve mahalle güncellemesi
    await db.query(
      `UPDATE public.users
       SET neighborhood_name = 'Caferağa',
           district_name = 'Kadıköy',
           city_name = 'İstanbul',
           approx_lat = 40.988,
           approx_lng = 29.026,
           avg_response_minutes = 12,
           verification_level = 'NEIGHBORHOOD_VERIFIED',
           onboarding_completed_at = CURRENT_TIMESTAMP
       WHERE id = $1;`,
      [userId],
    );

    // Negatif avg_response_minutes kısıtlamasını doğrula
    await expect(
      db.query(
        `UPDATE public.users SET avg_response_minutes = -5 WHERE id = $1;`,
        [userId],
      ),
    ).rejects.toThrow();

    // Herkese açık neighbor_profiles görünümü avg_response_minutes döndürür ancak PII (email, full_name, kvkk zaman damgası) sızdırmaz
    const publicProfileRes = await db.query<Record<string, unknown>>(
      `SELECT * FROM public.neighbor_profiles WHERE id = $1;`,
      [userId],
    );
    expect(publicProfileRes.rows).toHaveLength(1);
    const pub = publicProfileRes.rows[0]!;
    expect(pub.display_name).toBe("Elif Ş.");
    expect(pub.avg_response_minutes).toBe(12);
    expect(pub).not.toHaveProperty("email");
    expect(pub).not.toHaveProperty("full_name");
    expect(pub).not.toHaveProperty("kvkk_accepted_at");
    expect(pub).not.toHaveProperty("explicit_consent_at");

    // KVKK Hesap Silme: Kullanıcı kendi satırını sildiğinde CASCADE ile tüm verisi temizlenir
    await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [
        userId,
      ]);
      await tx.query(`DELETE FROM public.users WHERE id = $1;`, [userId]);
    });

    const afterDelete = await db.query(
      `SELECT id FROM public.users WHERE id = $1;`,
      [userId],
    );
    expect(afterDelete.rows).toHaveLength(0);
  });
});
