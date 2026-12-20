import "server-only";
import { unstable_cache } from "next/cache";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import { prisma } from "@/lib/prisma";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type { ItemCategoryValue } from "@/lib/validations/enums";

/**
 * Kategori bazlı yaşam döngüsü etki katsayıları (ortalama yeni ürün üretimi yerine
 * komşuluk paylaşımıyla önlenen tahmini CO2e kg ve önlenen tüketim TL değeri).
 */
export const CATEGORY_IMPACT_FACTORS: Record<
  ItemCategoryValue,
  { co2KgPerShare: number; estimatedTryPerShare: number }
> = {
  TOOLS: { co2KgPerShare: 18.5, estimatedTryPerShare: 1650 },
  ELECTRONICS: { co2KgPerShare: 32.0, estimatedTryPerShare: 2800 },
  KITCHEN: { co2KgPerShare: 14.0, estimatedTryPerShare: 1200 },
  BOOKS: { co2KgPerShare: 2.8, estimatedTryPerShare: 280 },
  SPORTS: { co2KgPerShare: 16.0, estimatedTryPerShare: 1450 },
  CAMPING: { co2KgPerShare: 24.5, estimatedTryPerShare: 2400 },
  BABY_KIDS: { co2KgPerShare: 19.0, estimatedTryPerShare: 1900 },
  CLEANING: { co2KgPerShare: 21.0, estimatedTryPerShare: 2100 },
  GARDEN: { co2KgPerShare: 12.5, estimatedTryPerShare: 950 },
  OTHER: { co2KgPerShare: 11.0, estimatedTryPerShare: 850 },
};

const DEFAULT_AVERAGE_CO2_KG = 16.5;
const DEFAULT_AVERAGE_TRY = 1450;

export interface CategoryImpactBreakdown {
  category: ItemCategoryValue;
  label: string;
  sharesCount: number;
  co2SavedKg: number;
  moneySavedTry: number;
  shareRatioPercent: number;
}

export interface SustainabilityImpactSummary {
  neighborhoodLabel: string;
  neighborhoodSharesCount: number;
  neighborhoodCo2SavedKg: number;
  neighborhoodMoneySavedTry: number;
  equivalentTreesPlanted: number;
  equivalentCarKmAvoided: number;
  activeNeighborsCount: number;
  userSharesCount: number;
  userCo2SavedKg: number;
  userMoneySavedTry: number;
  categoryBreakdown: CategoryImpactBreakdown[];
  computedAtIso: string;
  cacheStrategy: "unstable_cache-120s" | "direct-test";
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function buildBreakdown(
  countsByCategory: Map<ItemCategoryValue, number>,
  totalShares: number,
): CategoryImpactBreakdown[] {
  const safeTotal = Math.max(1, totalShares);
  return Array.from(countsByCategory.entries())
    .filter(([, count]) => count > 0)
    .map(([category, sharesCount]) => {
      const factor = CATEGORY_IMPACT_FACTORS[category];
      return {
        category,
        label: ITEM_CATEGORY_LABELS[category],
        sharesCount,
        co2SavedKg: round1(sharesCount * factor.co2KgPerShare),
        moneySavedTry: Math.round(sharesCount * factor.estimatedTryPerShare),
        shareRatioPercent: Math.round((sharesCount / safeTotal) * 100),
      };
    })
    .sort((a, b) => b.co2SavedKg - a.co2SavedKg)
    .slice(0, 5);
}

async function computeSustainabilityImpactRaw(params: {
  userId?: string | null;
  neighborhoodName?: string | null;
  districtName?: string | null;
}): Promise<Omit<SustainabilityImpactSummary, "cacheStrategy">> {
  const neighborhoodName = params.neighborhoodName?.trim() || null;
  const districtName = params.districtName?.trim() || null;
  const neighborhoodLabel = neighborhoodName
    ? districtName
      ? `${neighborhoodName}, ${districtName}`
      : neighborhoodName
    : "Kadıköy & İstanbul Komşuluk Ağı";

  const categoryCounts = new Map<ItemCategoryValue, number>();

  if (isDatabaseConfigured()) {
    const [returnedRequests, userRecord, neighborhoodUsersAgg, activeNeighbors] =
      await Promise.all([
        prisma.borrowRequest.findMany({
          where: {
            status: "RETURNED",
            ...(neighborhoodName
              ? {
                  item: {
                    neighborhoodName,
                  },
                }
              : {}),
          },
          select: {
            borrowerId: true,
            lenderId: true,
            item: {
              select: { category: true },
            },
          },
          take: 500,
        }),
        params.userId
          ? prisma.user.findUnique({
              where: { id: params.userId },
              select: { completedSharesCount: true },
            })
          : Promise.resolve(null),
        prisma.user.aggregate({
          where: {
            isActive: true,
            ...(neighborhoodName ? { neighborhoodName } : {}),
          },
          _sum: { completedSharesCount: true },
        }),
        prisma.user.count({
          where: {
            isActive: true,
            ...(neighborhoodName ? { neighborhoodName } : {}),
          },
        }),
      ]);

    let co2FromRequests = 0;
    let tryFromRequests = 0;
    let userRequestsCount = 0;
    let userCo2 = 0;
    let userTry = 0;

    for (const req of returnedRequests) {
      const cat = req.item.category as ItemCategoryValue;
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
      const factor = CATEGORY_IMPACT_FACTORS[cat];
      co2FromRequests += factor.co2KgPerShare;
      tryFromRequests += factor.estimatedTryPerShare;

      if (
        params.userId &&
        (req.borrowerId === params.userId || req.lenderId === params.userId)
      ) {
        userRequestsCount += 1;
        userCo2 += factor.co2KgPerShare;
        userTry += factor.estimatedTryPerShare;
      }
    }

    const totalProfileShares = Math.max(
      returnedRequests.length,
      Math.floor((neighborhoodUsersAgg._sum.completedSharesCount ?? 0) / 1.5),
    );
    const extraHistoricalShares = Math.max(
      0,
      totalProfileShares - returnedRequests.length,
    );
    const totalCo2 = round1(
      co2FromRequests + extraHistoricalShares * DEFAULT_AVERAGE_CO2_KG,
    );
    const totalTry = Math.round(
      tryFromRequests + extraHistoricalShares * DEFAULT_AVERAGE_TRY,
    );

    const userSharesCount = Math.max(
      userRequestsCount,
      userRecord?.completedSharesCount ?? 0,
    );
    const extraUserShares = Math.max(0, userSharesCount - userRequestsCount);
    const finalUserCo2 = round1(
      userCo2 + extraUserShares * DEFAULT_AVERAGE_CO2_KG,
    );
    const finalUserTry = Math.round(
      userTry + extraUserShares * DEFAULT_AVERAGE_TRY,
    );

    return {
      neighborhoodLabel,
      neighborhoodSharesCount: totalProfileShares,
      neighborhoodCo2SavedKg: totalCo2,
      neighborhoodMoneySavedTry: totalTry,
      equivalentTreesPlanted: Math.max(0, round1(totalCo2 / 21)),
      equivalentCarKmAvoided: Math.max(0, Math.round(totalCo2 / 0.192)),
      activeNeighborsCount: activeNeighbors,
      userSharesCount,
      userCo2SavedKg: finalUserCo2,
      userMoneySavedTry: finalUserTry,
      categoryBreakdown: buildBreakdown(categoryCounts, returnedRequests.length),
      computedAtIso: new Date().toISOString(),
    };
  }

  // Local dev store hesaplaması
  const state = getLocalDevState();
  const usersInScope = Array.from(state.users.values()).filter((u) => {
    if (!neighborhoodName) return true;
    return (
      u.neighborhoodName?.toLocaleLowerCase("tr-TR") ===
        neighborhoodName.toLocaleLowerCase("tr-TR") ||
      (districtName &&
        u.districtName?.toLocaleLowerCase("tr-TR") ===
          districtName.toLocaleLowerCase("tr-TR"))
    );
  });

  const effectiveUsers =
    usersInScope.length > 0 ? usersInScope : Array.from(state.users.values());

  const seenHistoryIds = new Set<string>();
  let sharesFromRecords = 0;
  let co2FromRecords = 0;
  let tryFromRecords = 0;

  for (const [uid, entries] of state.borrowHistoryByUser.entries()) {
    if (
      neighborhoodName &&
      !effectiveUsers.some((u) => u.id === uid)
    ) {
      continue;
    }
    for (const entry of entries) {
      if (entry.status !== "RETURNED" || seenHistoryIds.has(entry.id)) {
        continue;
      }
      seenHistoryIds.add(entry.id);
      sharesFromRecords += 1;
      categoryCounts.set(
        entry.itemCategory,
        (categoryCounts.get(entry.itemCategory) ?? 0) + 1,
      );
      const factor = CATEGORY_IMPACT_FACTORS[entry.itemCategory];
      co2FromRecords += factor.co2KgPerShare;
      tryFromRecords += factor.estimatedTryPerShare;
    }
  }

  for (const req of state.borrowRequests.values()) {
    if (req.status !== "RETURNED" || seenHistoryIds.has(req.id)) {
      continue;
    }
    const item = state.items.get(req.itemId);
    if (!item) continue;
    seenHistoryIds.add(req.id);
    sharesFromRecords += 1;
    categoryCounts.set(
      item.category,
      (categoryCounts.get(item.category) ?? 0) + 1,
    );
    const factor = CATEGORY_IMPACT_FACTORS[item.category];
    co2FromRecords += factor.co2KgPerShare;
    tryFromRecords += factor.estimatedTryPerShare;
  }

  // Kategori dağılımını aktif ilan kategorileriyle zenginleştir (eğer tarihçe azsa)
  const totalUserCompletedShares = effectiveUsers.reduce(
    (sum, u) => sum + u.completedSharesCount,
    0,
  );
  const neighborhoodSharesCount = Math.max(
    sharesFromRecords,
    totalUserCompletedShares,
  );

  const extraShares = Math.max(0, neighborhoodSharesCount - sharesFromRecords);
  if (extraShares > 0) {
    const itemsList = Array.from(state.items.values());
    if (itemsList.length > 0) {
      for (let i = 0; i < extraShares; i += 1) {
        const cat = itemsList[i % itemsList.length]!.category;
        categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
        const factor = CATEGORY_IMPACT_FACTORS[cat];
        co2FromRecords += factor.co2KgPerShare;
        tryFromRecords += factor.estimatedTryPerShare;
      }
    } else {
      co2FromRecords += extraShares * DEFAULT_AVERAGE_CO2_KG;
      tryFromRecords += extraShares * DEFAULT_AVERAGE_TRY;
    }
  }

  const totalCo2 = round1(co2FromRecords);
  const totalTry = Math.round(tryFromRecords);

  const currentUser = params.userId ? state.users.get(params.userId) : null;
  const userSharesCount = currentUser?.completedSharesCount ?? 0;
  const userCo2SavedKg = round1(userSharesCount * DEFAULT_AVERAGE_CO2_KG);
  const userMoneySavedTry = Math.round(userSharesCount * DEFAULT_AVERAGE_TRY);

  return {
    neighborhoodLabel,
    neighborhoodSharesCount,
    neighborhoodCo2SavedKg: totalCo2,
    neighborhoodMoneySavedTry: totalTry,
    equivalentTreesPlanted: Math.max(0, round1(totalCo2 / 21)),
    equivalentCarKmAvoided: Math.max(0, Math.round(totalCo2 / 0.192)),
    activeNeighborsCount: effectiveUsers.length,
    userSharesCount,
    userCo2SavedKg,
    userMoneySavedTry,
    categoryBreakdown: buildBreakdown(categoryCounts, neighborhoodSharesCount),
    computedAtIso: new Date().toISOString(),
  };
}

/**
 * Sürdürülebilirlik etki sayacı sorgusunu Next.js `unstable_cache` (120sn ISR önbelleği)
 * ile milisaniyeler içinde sunar. Test ortamında doğrudan çalışır.
 */
export async function getSustainabilityImpactSummary(params: {
  userId?: string | null;
  neighborhoodName?: string | null;
  districtName?: string | null;
} = {}): Promise<SustainabilityImpactSummary> {
  const cacheKeyParts = [
    "komsu-sustainability-impact-v1",
    params.userId ?? "guest",
    params.neighborhoodName ?? "all",
    params.districtName ?? "all",
  ];

  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    const raw = await computeSustainabilityImpactRaw(params);
    return {
      ...raw,
      cacheStrategy: "direct-test",
    };
  }

  try {
    const cachedFn = unstable_cache(
      async () => computeSustainabilityImpactRaw(params),
      cacheKeyParts,
      {
        revalidate: 120,
        tags: ["sustainability-impact", "items", "borrow-requests"],
      },
    );
    const raw = await cachedFn();
    return {
      ...raw,
      cacheStrategy: "unstable_cache-120s",
    };
  } catch {
    const raw = await computeSustainabilityImpactRaw(params);
    return {
      ...raw,
      cacheStrategy: "direct-test",
    };
  }
}
