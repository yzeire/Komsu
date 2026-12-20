import "server-only";
import { unstable_cache } from "next/cache";
import {
  buildDeterministicSemanticVector768,
  computeCosineSimilarity,
} from "@/lib/ai/gemini-item-service";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import { DEFAULT_DISCOVERY_CENTER } from "@/lib/discovery/discovery-service";
import { prisma } from "@/lib/prisma";
import {
  calculateHaversineDistanceMeters,
  formatApproximateDistanceLabel,
  formatPublicNeighborhoodLabel,
  roundDistanceForPrivacy,
} from "@/lib/security/location-privacy";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type {
  ItemCategoryValue,
  ItemConditionValue,
  ItemSharingTypeValue,
} from "@/lib/validations/enums";

export const MAX_RECOMMENDATION_RADIUS_METERS = 5000;
export const DEFAULT_RECOMMENDATION_RADIUS_METERS = 2500;

export interface RecommendedItemCard {
  id: string;
  title: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  sharingType: ItemSharingTypeValue;
  maxBorrowDays: number;
  neighborhoodLabel: string;
  distanceBucketMeters: number;
  distanceLabel: string;
  ownerDisplayName: string;
  ownerTrustScore: number;
  primaryImage: {
    publicUrl: string;
    altText: string;
  } | null;
  recommendationScore: number;
  recommendationReason: string;
  matchedInterestCategory: ItemCategoryValue | null;
}

export interface PersonalizedRecommendationsResult {
  items: RecommendedItemCard[];
  interestCategories: ItemCategoryValue[];
  radiusMeters: number;
  personalized: boolean;
  cacheStrategy: "unstable_cache-120s" | "direct-test";
}

function buildUserInterestProfileFromLocal(userId: string): {
  categoryWeights: Map<ItemCategoryValue, number>;
  interestText: string;
} {
  const state = getLocalDevState();
  const categoryWeights = new Map<ItemCategoryValue, number>();
  const textParts: string[] = [];

  const history = state.borrowHistoryByUser.get(userId) ?? [];
  for (const entry of history) {
    categoryWeights.set(
      entry.itemCategory,
      (categoryWeights.get(entry.itemCategory) ?? 0) + 1.5,
    );
    textParts.push(entry.itemTitle);
  }

  for (const req of state.borrowRequests.values()) {
    if (req.borrowerId !== userId) continue;
    const item = state.items.get(req.itemId);
    if (!item) continue;
    categoryWeights.set(
      item.category,
      (categoryWeights.get(item.category) ?? 0) + 2.0,
    );
    textParts.push(item.title, item.description);
  }

  for (const need of state.needRequests.values()) {
    if (need.requesterId !== userId) continue;
    categoryWeights.set(
      need.category,
      (categoryWeights.get(need.category) ?? 0) + 2.5,
    );
    textParts.push(need.title, need.description);
  }

  return {
    categoryWeights,
    interestText: textParts.join(" ").trim(),
  };
}

async function computeRecommendationsRaw(params: {
  userId?: string | null;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  limit: number;
}): Promise<Omit<PersonalizedRecommendationsResult, "cacheStrategy">> {
  const safeRadius = Math.min(
    Math.max(params.radiusMeters, 500),
    MAX_RECOMMENDATION_RADIUS_METERS,
  );
  const safeLimit = Math.min(Math.max(params.limit, 1), 12);

  if (isDatabaseConfigured()) {
    const [pastRequests, pastNeeds, candidateItems] = await Promise.all([
      params.userId
        ? prisma.borrowRequest.findMany({
            where: { borrowerId: params.userId },
            select: {
              item: {
                select: {
                  category: true,
                  title: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 15,
          })
        : Promise.resolve([]),
      params.userId
        ? prisma.needRequest.findMany({
            where: { requesterId: params.userId },
            select: {
              category: true,
              title: true,
              description: true,
            },
            orderBy: { createdAt: "desc" },
            take: 10,
          })
        : Promise.resolve([]),
      prisma.item.findMany({
        where: {
          status: "AVAILABLE",
          ...(params.userId ? { ownerId: { not: params.userId } } : {}),
        },
        include: {
          owner: {
            select: {
              displayName: true,
              trustScore: true,
              districtName: true,
              cityName: true,
            },
          },
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { publicUrl: true, altText: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
    ]);

    const categoryWeights = new Map<ItemCategoryValue, number>();
    const textParts: string[] = [];

    for (const r of pastRequests) {
      const cat = r.item.category as ItemCategoryValue;
      categoryWeights.set(cat, (categoryWeights.get(cat) ?? 0) + 2);
      textParts.push(r.item.title);
    }
    for (const n of pastNeeds) {
      const cat = n.category as ItemCategoryValue;
      categoryWeights.set(cat, (categoryWeights.get(cat) ?? 0) + 2.5);
      textParts.push(n.title, n.description);
    }

    const interestText = textParts.join(" ").trim();
    const interestVec = interestText
      ? buildDeterministicSemanticVector768(interestText)
      : null;

    const scored: RecommendedItemCard[] = [];
    for (const item of candidateItems) {
      const dist = calculateHaversineDistanceMeters(
        { lat: params.centerLat, lng: params.centerLng },
        { lat: item.approxLat, lng: item.approxLng },
      );
      if (dist > safeRadius) continue;

      const catWeight = categoryWeights.get(item.category) ?? 0;
      const proximityScore = Math.max(0, 1 - dist / safeRadius);
      const trustScoreNorm = Math.min(1, item.owner.trustScore / 5);

      let semanticScore = 0;
      if (interestVec) {
        const itemVec = buildDeterministicSemanticVector768(
          `${item.title} ${ITEM_CATEGORY_LABELS[item.category]} ${item.description} ${item.aiGeneratedTags.join(" ")}`,
        );
        semanticScore = computeCosineSimilarity(interestVec, itemVec);
      }

      const totalScore = Number(
        (
          (catWeight > 0 ? Math.min(0.45, catWeight * 0.15) : 0) +
          semanticScore * 0.3 +
          proximityScore * 0.25 +
          trustScoreNorm * 0.1
        ).toFixed(3),
      );

      const distanceLabel = formatApproximateDistanceLabel(dist);
      const reason =
        catWeight > 0
          ? `${ITEM_CATEGORY_LABELS[item.category]} ilginle eşleşti • ${distanceLabel}`
          : semanticScore >= 0.32
            ? `Geçmiş aramalarına benzer • ${distanceLabel}`
            : `Mahallende müsait ve güvenilir • ${distanceLabel}`;

      scored.push({
        id: item.id,
        title: item.title,
        category: item.category,
        condition: item.condition,
        sharingType: item.sharingType,
        maxBorrowDays: item.maxBorrowDays,
        neighborhoodLabel: formatPublicNeighborhoodLabel({
          neighborhoodName: item.neighborhoodName,
          districtName: item.owner.districtName,
          cityName: item.owner.cityName,
        }),
        distanceBucketMeters: roundDistanceForPrivacy(dist),
        distanceLabel,
        ownerDisplayName: item.owner.displayName,
        ownerTrustScore: item.owner.trustScore,
        primaryImage: item.images[0]
          ? {
              publicUrl: item.images[0].publicUrl,
              altText: item.images[0].altText,
            }
          : null,
        recommendationScore: totalScore,
        recommendationReason: reason,
        matchedInterestCategory: catWeight > 0 ? item.category : null,
      });
    }

    scored.sort((a, b) => b.recommendationScore - a.recommendationScore);

    return {
      items: scored.slice(0, safeLimit),
      interestCategories: Array.from(categoryWeights.keys()),
      radiusMeters: safeRadius,
      personalized: categoryWeights.size > 0,
    };
  }

  // Local dev store
  const state = getLocalDevState();
  const { categoryWeights, interestText } = params.userId
    ? buildUserInterestProfileFromLocal(params.userId)
    : { categoryWeights: new Map<ItemCategoryValue, number>(), interestText: "" };

  const interestVec = interestText
    ? buildDeterministicSemanticVector768(interestText)
    : null;

  const scored: RecommendedItemCard[] = [];
  for (const item of state.items.values()) {
    if (item.status !== "AVAILABLE") continue;
    if (params.userId && item.ownerId === params.userId) continue;

    const owner = state.users.get(item.ownerId);
    if (!owner) continue;

    const lat = item.approxLat ?? owner.approxLat;
    const lng = item.approxLng ?? owner.approxLng;
    if (lat == null || lng == null) continue;

    const dist = calculateHaversineDistanceMeters(
      { lat: params.centerLat, lng: params.centerLng },
      { lat, lng },
    );

    // Güvenlik kuralı: Mahalle yarıçapı dışındaki eşyalar önerilmez
    if (dist > safeRadius) continue;

    const catWeight = categoryWeights.get(item.category) ?? 0;
    const proximityScore = Math.max(0, 1 - dist / safeRadius);
    const trustScoreNorm = Math.min(1, owner.trustScore / 5);

    let semanticScore = 0;
    if (interestVec) {
      const itemVec =
        item.embedding && item.embedding.length === 768
          ? item.embedding
          : buildDeterministicSemanticVector768(
              `${item.title} ${ITEM_CATEGORY_LABELS[item.category]} ${item.description}`,
            );
      semanticScore = computeCosineSimilarity(interestVec, itemVec);
    }

    const totalScore = Number(
      (
        (catWeight > 0 ? Math.min(0.45, catWeight * 0.15) : 0) +
        semanticScore * 0.3 +
        proximityScore * 0.25 +
        trustScoreNorm * 0.1
      ).toFixed(3),
    );

    const distanceLabel = formatApproximateDistanceLabel(dist);
    const reason =
      catWeight > 0
        ? `${ITEM_CATEGORY_LABELS[item.category]} ilginle eşleşti • ${distanceLabel}`
        : semanticScore >= 0.32
          ? `Geçmiş ilgilerinle uyumlu • ${distanceLabel}`
          : `Mahallende müsait ve güvenilir • ${distanceLabel}`;

    scored.push({
      id: item.id,
      title: item.title,
      category: item.category,
      condition: item.condition,
      sharingType: item.sharingType,
      maxBorrowDays: item.maxBorrowDays,
      neighborhoodLabel: formatPublicNeighborhoodLabel({
        neighborhoodName: item.neighborhoodName ?? owner.neighborhoodName,
        districtName: item.districtName ?? owner.districtName,
        cityName: item.cityName ?? owner.cityName,
      }),
      distanceBucketMeters: roundDistanceForPrivacy(dist),
      distanceLabel,
      ownerDisplayName: owner.displayName,
      ownerTrustScore: owner.trustScore,
      primaryImage: item.primaryImage
        ? {
            publicUrl: item.primaryImage.publicUrl,
            altText: item.primaryImage.altText,
          }
        : null,
      recommendationScore: totalScore,
      recommendationReason: reason,
      matchedInterestCategory: catWeight > 0 ? item.category : null,
    });
  }

  scored.sort((a, b) => b.recommendationScore - a.recommendationScore);

  return {
    items: scored.slice(0, safeLimit),
    interestCategories: Array.from(categoryWeights.keys()),
    radiusMeters: safeRadius,
    personalized: categoryWeights.size > 0,
  };
}

/**
 * Ana sayfa "Yakınında İşine Yarayabilecekler" kişiselleştirilmiş öneri motoru.
 * Next.js `unstable_cache` (120sn ISR önbelleği) ile milisaniyeler içinde yanıt verir.
 */
export async function getPersonalizedNearbyRecommendations(params: {
  userId?: string | null;
  center?: { lat: number; lng: number } | null;
  radiusMeters?: number;
  limit?: number;
} = {}): Promise<PersonalizedRecommendationsResult> {
  const center = params.center ?? DEFAULT_DISCOVERY_CENTER;
  const radiusMeters =
    params.radiusMeters ?? DEFAULT_RECOMMENDATION_RADIUS_METERS;
  const limit = params.limit ?? 6;

  // Koordinatları 2 ondalık basamağa yuvarlayarak önbellek anahtarı patlamasını ve kesin konum sızıntısını önle
  const latBucket = center.lat.toFixed(2);
  const lngBucket = center.lng.toFixed(2);

  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    const raw = await computeRecommendationsRaw({
      userId: params.userId,
      centerLat: center.lat,
      centerLng: center.lng,
      radiusMeters,
      limit,
    });
    return {
      ...raw,
      cacheStrategy: "direct-test",
    };
  }

  try {
    const cachedFn = unstable_cache(
      async () =>
        computeRecommendationsRaw({
          userId: params.userId,
          centerLat: center.lat,
          centerLng: center.lng,
          radiusMeters,
          limit,
        }),
      [
        "komsu-recommendations-v1",
        params.userId ?? "guest",
        latBucket,
        lngBucket,
        String(radiusMeters),
        String(limit),
      ],
      {
        revalidate: 120,
        tags: ["recommendations", "items"],
      },
    );
    const raw = await cachedFn();
    return {
      ...raw,
      cacheStrategy: "unstable_cache-120s",
    };
  } catch {
    const raw = await computeRecommendationsRaw({
      userId: params.userId,
      centerLat: center.lat,
      centerLng: center.lng,
      radiusMeters,
      limit,
    });
    return {
      ...raw,
      cacheStrategy: "direct-test",
    };
  }
}
