import type { BadgeTone, StatusBadgeMeta } from "@/lib/constants/status-badges";
import { VERIFICATION_LEVEL_BADGES } from "@/lib/constants/status-badges";
import { formatPublicNeighborhoodLabel } from "@/lib/security/location-privacy";
import type { VerificationLevelValue } from "@/lib/validations/enums";

export type NeighborTrustBadgeKey =
  | "VERIFIED_NEIGHBOR"
  | "FAST_RESPONDER"
  | "TRUSTED_SHARER"
  | "NEW_NEIGHBOR";

export interface NeighborTrustBadge extends StatusBadgeMeta {
  key: NeighborTrustBadgeKey;
  iconName: "ShieldCheck" | "Zap" | "Award" | "Sprout";
}

export const FAST_RESPONSE_THRESHOLD_MINUTES = 30;
export const TRUSTED_SHARER_MIN_SHARES = 3;
export const TRUSTED_SHARER_MIN_SCORE = 4.5;

export interface TrustComputationInput {
  verificationLevel: VerificationLevelValue;
  trustScore: number;
  completedSharesCount: number;
  avgResponseMinutes?: number | null;
}

/**
 * Komşu profili metriklerinden ("Doğrulanmış Komşu", "Hızlı Yanıt",
 * "Güvenilir Paylaşımcı") rozetlerini deterministik olarak hesaplar.
 */
export function computeNeighborTrustBadges(
  input: TrustComputationInput,
): NeighborTrustBadge[] {
  const badges: NeighborTrustBadge[] = [];

  const isVerifiedNeighbor =
    input.verificationLevel === "NEIGHBORHOOD_VERIFIED" ||
    input.verificationLevel === "PHONE_VERIFIED" ||
    input.verificationLevel === "EMAIL_VERIFIED";

  if (isVerifiedNeighbor) {
    const tone: BadgeTone =
      input.verificationLevel === "NEIGHBORHOOD_VERIFIED" ||
      input.verificationLevel === "PHONE_VERIFIED"
        ? "success"
        : "info";

    badges.push({
      key: "VERIFIED_NEIGHBOR",
      label: "Doğrulanmış Komşu",
      description:
        input.verificationLevel === "NEIGHBORHOOD_VERIFIED"
          ? "E-posta ve gizlilik korumalı mahalle doğrulaması tamamlandı."
          : VERIFICATION_LEVEL_BADGES[input.verificationLevel].description,
      tone,
      iconName: "ShieldCheck",
    });
  } else {
    badges.push({
      key: "NEW_NEIGHBOR",
      label: "Yeni Komşu",
      description: "Mahalleye yeni katıldı, doğrulama adımlarını tamamlıyor.",
      tone: "neutral",
      iconName: "Sprout",
    });
  }

  if (
    typeof input.avgResponseMinutes === "number" &&
    input.avgResponseMinutes >= 0 &&
    input.avgResponseMinutes <= FAST_RESPONSE_THRESHOLD_MINUTES
  ) {
    badges.push({
      key: "FAST_RESPONDER",
      label: "Hızlı Yanıt",
      description: `Ödünç taleplerine ortalama ${input.avgResponseMinutes} dakika içinde yanıt veriyor.`,
      tone: "info",
      iconName: "Zap",
    });
  }

  if (
    input.completedSharesCount >= TRUSTED_SHARER_MIN_SHARES &&
    input.trustScore >= TRUSTED_SHARER_MIN_SCORE
  ) {
    badges.push({
      key: "TRUSTED_SHARER",
      label: "Güvenilir Paylaşımcı",
      description: `${input.completedSharesCount} başarılı mahalle paylaşımı ve yüksek komşu memnuniyeti.`,
      tone: "success",
      iconName: "Award",
    });
  }

  return badges;
}

export interface RawUserRecordForPublicView {
  id: string;
  displayName: string;
  avatarUrl?: string | null;
  bio?: string | null;
  verificationLevel: VerificationLevelValue;
  trustScore: number;
  reviewsCount?: number;
  completedSharesCount: number;
  avgResponseMinutes?: number | null;
  neighborhoodName?: string | null;
  districtName?: string | null;
  cityName?: string | null;
  approxRadiusMeters?: number | null;
  createdAt: Date | string;
  // Aşağıdaki hassas alanlar gelse bile sanitizePublicNeighborProfile tarafından KESİNLİKLE ayıklanır
  email?: unknown;
  fullName?: unknown;
  phoneHash?: unknown;
  isModerator?: unknown;
  approxLat?: unknown;
  approxLng?: unknown;
  lat?: unknown;
  lng?: unknown;
  kvkkAcceptedAt?: unknown;
  explicitConsentAt?: unknown;
}

export interface PublicNeighborProfile {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  verificationLevel: VerificationLevelValue;
  trustScore: number;
  reviewsCount: number;
  completedSharesCount: number;
  avgResponseMinutes: number | null;
  neighborhoodName: string | null;
  districtName: string | null;
  cityName: string | null;
  approxRadiusMeters: number;
  neighborhoodLabel: string;
  joinedAtIso: string;
  trustBadges: NeighborTrustBadge[];
}

/**
 * Herkese açık profil veya istemci bileşenlerine gönderilecek kullanıcı verisinden
 * tüm PII (`email`, `fullName`, `phoneHash`, KVKK zaman damgaları) ve koordinat
 * (`lat`, `lng`, `approxLat`, `approxLng`) alanlarını kesin olarak temizler.
 */
export function sanitizePublicNeighborProfile(
  record: RawUserRecordForPublicView,
): PublicNeighborProfile {
  const approxRadiusMeters = Math.max(300, record.approxRadiusMeters ?? 500);
  const createdAtDate =
    record.createdAt instanceof Date
      ? record.createdAt
      : new Date(record.createdAt);

  return {
    id: record.id,
    displayName: record.displayName,
    avatarUrl: record.avatarUrl ?? null,
    bio: record.bio ?? null,
    verificationLevel: record.verificationLevel,
    trustScore: Number(record.trustScore.toFixed(2)),
    reviewsCount: Math.max(0, Math.trunc(record.reviewsCount ?? 0)),
    completedSharesCount: record.completedSharesCount,
    avgResponseMinutes: record.avgResponseMinutes ?? null,
    neighborhoodName: record.neighborhoodName ?? null,
    districtName: record.districtName ?? null,
    cityName: record.cityName ?? null,
    approxRadiusMeters,
    neighborhoodLabel: formatPublicNeighborhoodLabel({
      neighborhoodName: record.neighborhoodName,
      districtName: record.districtName,
      cityName: record.cityName,
      approxRadiusMeters,
    }),
    joinedAtIso: createdAtDate.toISOString(),
    trustBadges: computeNeighborTrustBadges({
      verificationLevel: record.verificationLevel,
      trustScore: record.trustScore,
      completedSharesCount: record.completedSharesCount,
      avgResponseMinutes: record.avgResponseMinutes,
    }),
  };
}
