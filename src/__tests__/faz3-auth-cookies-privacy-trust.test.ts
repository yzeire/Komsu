import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  signLocalSessionToken,
  verifyLocalSessionToken,
} from "@/lib/auth/edge-token";
import { translateAuthErrorTr } from "@/lib/auth/error-messages";
import {
  containsExactStreetAddress,
  formatPublicNeighborhoodLabel,
  prepareNeighborhoodStoragePayload,
} from "@/lib/security/location-privacy";
import {
  enforceSecureAuthCookieOptions,
  LOCAL_AUTH_COOKIE_NAME,
} from "@/lib/supabase/cookies";
import { updateSessionAndGuardRoutes } from "@/lib/supabase/middleware";
import {
  computeNeighborTrustBadges,
  sanitizePublicNeighborProfile,
} from "@/lib/trust/trust-badges";
import {
  deleteAccountFormSchema,
  onboardingStep2Schema,
  sanitizeNextRedirectPath,
  signUpFormSchema,
  validateWithZod,
} from "@/lib/validations";

describe("Faz 3 — HttpOnly & Secure Oturum Çerezleri ve Edge HMAC Doğrulaması", () => {
  it("her ortamda HttpOnly=true ve production/HTTPS altında zorunlu Secure=true uygular", () => {
    const prodOptions = enforceSecureAuthCookieOptions(
      { httpOnly: false, secure: false },
      { isProduction: true },
    );

    expect(prodOptions.httpOnly).toBe(true);
    expect(prodOptions.secure).toBe(true);
    expect(prodOptions.sameSite).toBe("lax");
    expect(prodOptions.path).toBe("/");

    const httpsDevOptions = enforceSecureAuthCookieOptions(
      { httpOnly: false },
      { isProduction: false, isHttps: true },
    );
    expect(httpsDevOptions.httpOnly).toBe(true);
    expect(httpsDevOptions.secure).toBe(true);
  });

  it("imzalı oturum jetonunu doğrular, sahte veya süresi dolmuş jetonları reddeder", async () => {
    const validToken = await signLocalSessionToken(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        email: "ayse@komsu.local",
        emailVerified: true,
        onboardingCompleted: true,
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      "test-secret-key",
    );

    const verified = await verifyLocalSessionToken(
      validToken,
      "test-secret-key",
    );
    expect(verified?.sub).toBe("11111111-1111-4111-8111-111111111111");

    const wrongSecret = await verifyLocalSessionToken(
      validToken,
      "different-secret",
    );
    expect(wrongSecret).toBeNull();

    const expiredToken = await signLocalSessionToken(
      {
        sub: "11111111-1111-4111-8111-111111111111",
        email: "ayse@komsu.local",
        emailVerified: true,
        onboardingCompleted: true,
        exp: Math.floor(Date.now() / 1000) - 10,
      },
      "test-secret-key",
    );
    expect(
      await verifyLocalSessionToken(expiredToken, "test-secret-key"),
    ).toBeNull();
  });

  it("middleware korumalı sayfalara anonim erişimi /giris?next=... ile yönlendirir ve open-redirect saldırısını önler", async () => {
    expect(sanitizeNextRedirectPath("https://attacker.tld/phish")).toBe(
      "/profil",
    );
    expect(sanitizeNextRedirectPath("//attacker.tld")).toBe("/profil");
    expect(sanitizeNextRedirectPath("/profil/kvkk")).toBe("/profil/kvkk");

    const anonReq = new NextRequest("http://localhost:3000/profil/kvkk");
    const anonRes = await updateSessionAndGuardRoutes(anonReq);
    expect(anonRes.status).toBe(307);
    expect(anonRes.headers.get("location")).toBe(
      "http://localhost:3000/giris?next=%2Fprofil%2Fkvkk",
    );

    const sessionToken = await signLocalSessionToken({
      sub: "11111111-1111-4111-8111-111111111111",
      email: "ayse@komsu.local",
      emailVerified: true,
      onboardingCompleted: true,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const authLoginReq = new NextRequest("http://localhost:3000/giris", {
      headers: {
        cookie: `${LOCAL_AUTH_COOKIE_NAME}=${sessionToken}`,
      },
    });
    const authLoginRes = await updateSessionAndGuardRoutes(authLoginReq);
    expect(authLoginRes.status).toBe(307);
    expect(authLoginRes.headers.get("location")).toBe(
      "http://localhost:3000/profil",
    );
  });
});

describe("Faz 3 — Tam Ev Adresi Engelleme, ~500m Bulanıklaştırma ve Koordinat Sızıntı Koruması", () => {
  it("sokak, bina, kat ve daire numarası içeren açık ev adreslerini reddeder", () => {
    expect(containsExactStreetAddress("Moda Caddesi No: 42 Daire: 5")).toBe(
      true,
    );
    expect(containsExactStreetAddress("Bahariye Sok. Kat 3 Apt 8")).toBe(true);
    expect(containsExactStreetAddress("Caferağa")).toBe(false);
    expect(containsExactStreetAddress("ODTÜ Kampüsü")).toBe(false);

    expect(() =>
      prepareNeighborhoodStoragePayload({
        cityName: "İstanbul",
        districtName: "Kadıköy",
        neighborhoodName: "Moda Cad. No: 18 Daire 4",
        rawCoordinates: { lat: 40.9851234, lng: 29.0279876 },
      }),
    ).toThrow(/sokak, bina veya daire/i);

    const step2Bad = validateWithZod(onboardingStep2Schema, {
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Caferağa Mah. Bademaltı Sokak No:12",
      location: { lat: 40.988, lng: 29.027, radiusMeters: 500 },
    });
    expect(step2Bad.ok).toBe(false);
  });

  it("ham GPS koordinatlarını ~500m mahalle hücresine yuvarlar ve istemci profilinden koordinatları/PII alanlarını temizler", () => {
    const exactGps = { lat: 40.9881765, lng: 29.0269432 };
    const stored = prepareNeighborhoodStoragePayload({
      cityName: "İstanbul",
      districtName: "Kadıköy",
      neighborhoodName: "Caferağa",
      rawCoordinates: exactGps,
    });

    expect(stored.approxRadiusMeters).toBe(500);
    expect(stored.approxLat).not.toBe(exactGps.lat);
    expect(stored.approxLng).not.toBe(exactGps.lng);

    const publicView = sanitizePublicNeighborProfile({
      id: "11111111-1111-4111-8111-111111111111",
      displayName: "Ayşe Y.",
      fullName: "Ayşe Yılmaz",
      email: "ayse.gizli@mahalle.com",
      phoneHash: "gizli_telefon_hash",
      bio: "Ahşap el aletleri paylaşıyorum.",
      verificationLevel: "NEIGHBORHOOD_VERIFIED",
      trustScore: 4.95,
      completedSharesCount: 12,
      avgResponseMinutes: 14,
      neighborhoodName: stored.neighborhoodName,
      districtName: stored.districtName,
      cityName: stored.cityName,
      approxLat: stored.approxLat,
      approxLng: stored.approxLng,
      lat: exactGps.lat,
      lng: exactGps.lng,
      approxRadiusMeters: stored.approxRadiusMeters,
      kvkkAcceptedAt: new Date(),
      explicitConsentAt: new Date(),
      createdAt: new Date("2026-10-01T10:00:00Z"),
    });

    expect(publicView).not.toHaveProperty("email");
    expect(publicView).not.toHaveProperty("fullName");
    expect(publicView).not.toHaveProperty("phoneHash");
    expect(publicView).not.toHaveProperty("approxLat");
    expect(publicView).not.toHaveProperty("approxLng");
    expect(publicView).not.toHaveProperty("lat");
    expect(publicView).not.toHaveProperty("lng");
    expect(publicView).not.toHaveProperty("kvkkAcceptedAt");
    expect(publicView.neighborhoodLabel).toBe(
      formatPublicNeighborhoodLabel(stored),
    );
    expect(publicView.neighborhoodLabel).toContain("~500m");
  });
});

describe("Faz 3 — Komşuluk Güven Rozetleri, Kayıt/KVKK Doğrulamaları ve Türkçe Hata Mesajları", () => {
  it("Doğrulanmış Komşu, Hızlı Yanıt ve Güvenilir Paylaşımcı rozetlerini doğru üretir", () => {
    const verifiedFastBadges = computeNeighborTrustBadges({
      verificationLevel: "NEIGHBORHOOD_VERIFIED",
      trustScore: 4.9,
      completedSharesCount: 7,
      avgResponseMinutes: 15,
    });

    expect(verifiedFastBadges.map((b) => b.label)).toEqual([
      "Doğrulanmış Komşu",
      "Hızlı Yanıt",
      "Güvenilir Paylaşımcı",
    ]);

    const newNeighborBadges = computeNeighborTrustBadges({
      verificationLevel: "UNVERIFIED",
      trustScore: 5.0,
      completedSharesCount: 0,
      avgResponseMinutes: null,
    });

    expect(newNeighborBadges.map((b) => b.label)).toEqual(["Yeni Komşu"]);
  });

  it("kayıt formunda KVKK ve açık rıza onaylarını zorunlu tutar; hesap silmede onay cümlesini denetler", () => {
    const missingConsent = validateWithZod(signUpFormSchema, {
      fullName: "Zeynep Demir",
      displayName: "Zeynep D.",
      email: "zeynep@mahalle.com",
      password: "GucluSifre2026",
      kvkkAccepted: true,
      explicitConsent: false,
    });

    expect(missingConsent.ok).toBe(false);
    if (!missingConsent.ok) {
      expect(missingConsent.fieldErrors.explicitConsent?.[0]).toContain(
        "açık rıza",
      );
    }

    const badDelete = validateWithZod(deleteAccountFormSchema, {
      confirmationText: "sil",
      acknowledgeIrreversible: true,
    });
    expect(badDelete.ok).toBe(false);

    const validDelete = validateWithZod(deleteAccountFormSchema, {
      confirmationText: "HESABIMI SIL",
      acknowledgeIrreversible: true,
    });
    expect(validDelete.ok).toBe(true);

    expect(
      translateAuthErrorTr({ message: "Invalid login credentials" }),
    ).toContain("E-posta adresi veya şifre hatalı");
  });
});
