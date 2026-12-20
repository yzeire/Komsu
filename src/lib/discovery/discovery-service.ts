import "server-only";
import { Prisma } from "@prisma/client";
import {
  buildDeterministicSemanticVector768,
  computeCosineSimilarity,
  generateQueryEmbedding768,
  type GeminiLikeClient,
} from "@/lib/ai/gemini-item-service";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import { prisma } from "@/lib/prisma";
import {
  blurCoordinates,
  calculateHaversineDistanceMeters,
  DEFAULT_PRIVACY_RADIUS_METERS,
  formatApproximateDistanceLabel,
  formatPublicNeighborhoodLabel,
  MIN_PRIVACY_RADIUS_METERS,
  NEIGHBORHOOD_PRESETS,
  roundDistanceForPrivacy,
} from "@/lib/security/location-privacy";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import { computeNeighborTrustBadges } from "@/lib/trust/trust-badges";
import {
  decodeDiscoveryCursor,
  encodeDiscoveryCursor,
  type DiscoveryQueryInput,
  type DiscoveryRadiusMeters,
  type DiscoverySortOption,
  type DiscoveryStatusFilter,
} from "@/lib/validations/discovery";
import type {
  ItemCategoryValue,
  ItemConditionValue,
  ItemSharingTypeValue,
  ItemStatusValue,
  VerificationLevelValue,
} from "@/lib/validations/enums";

export const DEFAULT_DISCOVERY_CENTER = NEIGHBORHOOD_PRESETS[0]!.center;
export const DEFAULT_DISCOVERY_NEIGHBORHOOD = {
  cityName: NEIGHBORHOOD_PRESETS[0]!.cityName,
  districtName: NEIGHBORHOOD_PRESETS[0]!.districtName,
  neighborhoodName: NEIGHBORHOOD_PRESETS[0]!.neighborhoodName,
};

/**
 * Gizlilik korumalı harita bölgesi:
 * Tam ev pini yerine yalnızca en az 300m-500m bulanıklaştırılmış mahalle çemberi döndürülür.
 */
export interface PrivacySafeMapZone {
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
}

export interface DiscoveryOwnerSummary {
  id: string;
  displayName: string;
  trustScore: number;
  completedSharesCount: number;
  verificationLevel: VerificationLevelValue;
  avgResponseMinutes: number | null;
  primaryBadgeLabel: string;
}

export interface DiscoveryItemCard {
  id: string;
  title: string;
  descriptionSnippet: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  sharingType: ItemSharingTypeValue;
  status: ItemStatusValue;
  maxBorrowDays: number;
  aiGeneratedTags: string[];
  neighborhoodName: string | null;
  districtName: string | null;
  cityName: string | null;
  neighborhoodLabel: string;
  distanceBucketMeters: number;
  distanceLabel: string;
  mapZone: PrivacySafeMapZone;
  primaryImage: {
    id: string;
    publicUrl: string;
    altText: string;
    width: number | null;
    height: number | null;
  } | null;
  owner: DiscoveryOwnerSummary;
  matchType: "hybrid" | "semantic" | "keyword" | "nearby";
  relevanceScore: number;
  createdAtIso: string;
}

export interface DiscoverySearchResult {
  items: DiscoveryItemCard[];
  nextCursor: string | null;
  hasMore: boolean;
  totalInRadius: number;
  appliedFilters: {
    q: string | null;
    category: ItemCategoryValue | null;
    sharingType: ItemSharingTypeValue | null;
    status: DiscoveryStatusFilter;
    radiusMeters: DiscoveryRadiusMeters;
    sort: DiscoverySortOption;
  };
  searchCenter: {
    lat: number;
    lng: number;
    radiusMeters: DiscoveryRadiusMeters;
  };
  searchMode: "postgis-pgvector" | "local-hybrid";
  queryEmbeddingProvider?: "gemini-embedding" | "local-semantic-fallback";
}

export interface PostgisDiscoverySqlSpec {
  usesStDWithin: true;
  usesPgVectorCosine: boolean;
  usesCursorPagination: boolean;
  allowedStatuses: readonly ItemStatusValue[];
  radiusMeters: DiscoveryRadiusMeters;
  sqlPreview: string;
}

/**
 * PostGIS `ST_DWithin` + `pgvector` kosinüs benzerliği + cursor-based pagination
 * sorgu şablonunu belgelendirme ve test doğrulaması için üretir.
 */
export function buildPostgisHybridDiscoverySqlSpec(params: {
  hasQuery: boolean;
  hasCursor: boolean;
  statusFilter: DiscoveryStatusFilter;
  radiusMeters: DiscoveryRadiusMeters;
}): PostgisDiscoverySqlSpec {
  const allowedStatuses: readonly ItemStatusValue[] =
    params.statusFilter === "AVAILABLE"
      ? ["AVAILABLE"]
      : ["AVAILABLE", "RESERVED", "BORROWED"];

  const sqlPreview = [
    `SELECT i.id, i.title, i.description, i.category, i.condition, i.sharing_type, i.status,`,
    `       i.max_borrow_days, i.ai_generated_tags, i.neighborhood_name,`,
    `       i.approx_lat, i.approx_lng, i.approx_radius_meters, i.created_at,`,
    `       ST_Distance(i.approx_location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography) AS distance_meters`,
    params.hasQuery
      ? `, GREATEST(0, 1 - (i.embedding <=> $query_vec::vector)) AS semantic_score`
      : `, 0::float8 AS semantic_score`,
    `FROM items i`,
    `INNER JOIN users u ON u.id = i.owner_id`,
    `WHERE i.status = ANY($statuses::item_status[])`,
    `  AND i.approx_location IS NOT NULL`,
    `  AND ST_DWithin(i.approx_location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography, $radius_meters)`,
    params.hasCursor
      ? `  AND (i.created_at, i.id) < ($cursor_created_at::timestamptz, $cursor_id::uuid)`
      : "",
    `ORDER BY hybrid_score DESC, i.created_at DESC, i.id DESC`,
    `LIMIT $limit_plus_one`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    usesStDWithin: true,
    usesPgVectorCosine: params.hasQuery,
    usesCursorPagination: params.hasCursor,
    allowedStatuses,
    radiusMeters: params.radiusMeters,
    sqlPreview,
  };
}

function tokenizeTurkishQuery(input: string): string[] {
  const stopWords = new Set([
    "ve",
    "ile",
    "için",
    "icin",
    "bir",
    "bu",
    "şu",
    "su",
    "da",
    "de",
    "mi",
    "mı",
    "mu",
    "mü",
    "lazım",
    "lazim",
    "arıyorum",
    "ariyorum",
    "istiyorum",
    "yakın",
    "yakin",
  ]);

  return input
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü\s-]/g, " ")
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !stopWords.has(t));
}

function computeTurkishKeywordScore(
  query: string,
  haystack: {
    title: string;
    description: string;
    category: ItemCategoryValue;
    tags: readonly string[];
    neighborhoodName: string | null;
  },
): number {
  const tokens = tokenizeTurkishQuery(query);
  if (tokens.length === 0) {
    return 0;
  }

  const titleLower = haystack.title.toLocaleLowerCase("tr-TR");
  const descLower = haystack.description.toLocaleLowerCase("tr-TR");
  const tagsLower = haystack.tags.join(" ").toLocaleLowerCase("tr-TR");
  const categoryLower =
    ITEM_CATEGORY_LABELS[haystack.category].toLocaleLowerCase("tr-TR");
  const neighborhoodLower = (haystack.neighborhoodName ?? "").toLocaleLowerCase(
    "tr-TR",
  );

  let matchedWeight = 0;
  for (const token of tokens) {
    const stem = token.length >= 4 ? token.slice(0, 4) : token;
    if (titleLower.includes(token) || tagsLower.includes(token)) {
      matchedWeight += 1.0;
    } else if (
      descLower.includes(token) ||
      categoryLower.includes(token) ||
      neighborhoodLower.includes(token)
    ) {
      matchedWeight += 0.75;
    } else if (
      stem.length >= 4 &&
      (titleLower.includes(stem) ||
        descLower.includes(stem) ||
        tagsLower.includes(stem) ||
        categoryLower.includes(stem))
    ) {
      matchedWeight += 0.5;
    }
  }

  return Math.min(1, matchedWeight / tokens.length);
}

function buildPrivacySafeMapZone(
  approxLat: number,
  approxLng: number,
  approxRadiusMeters: number,
): PrivacySafeMapZone {
  const safeRadius = Math.max(
    MIN_PRIVACY_RADIUS_METERS,
    approxRadiusMeters || DEFAULT_PRIVACY_RADIUS_METERS,
  );
  const reblurred = blurCoordinates(
    { lat: approxLat, lng: approxLng },
    safeRadius,
  );
  return {
    centerLat: reblurred.approxLat,
    centerLng: reblurred.approxLng,
    radiusMeters: reblurred.approxRadiusMeters,
  };
}

function buildDescriptionSnippet(description: string): string {
  const cleaned = description.trim().replace(/\s+/g, " ");
  if (cleaned.length <= 140) {
    return cleaned;
  }
  return `${cleaned.slice(0, 137).trimEnd()}...`;
}

function resolvePrimaryTrustBadgeLabel(owner: {
  verificationLevel: VerificationLevelValue;
  trustScore: number;
  completedSharesCount: number;
  avgResponseMinutes: number | null;
}): string {
  const badges = computeNeighborTrustBadges(owner);
  return badges[0]?.label ?? "Komşu Üye";
}

interface RawPostgisDiscoveryRow {
  id: string;
  title: string;
  description: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  sharing_type: ItemSharingTypeValue;
  status: ItemStatusValue;
  max_borrow_days: number;
  ai_generated_tags: string[] | null;
  neighborhood_name: string | null;
  approx_lat: number;
  approx_lng: number;
  approx_radius_meters: number;
  created_at: Date;
  owner_id: string;
  owner_display_name: string;
  owner_trust_score: number;
  owner_completed_shares: number;
  owner_verification_level: VerificationLevelValue;
  owner_avg_response_minutes: number | null;
  owner_district_name: string | null;
  owner_city_name: string | null;
  image_id: string | null;
  image_public_url: string | null;
  image_alt_text: string | null;
  image_width: number | null;
  image_height: number | null;
  distance_meters: number;
  semantic_score: number;
  total_count: bigint | number;
}

/**
 * Konum bazlı (PostGIS `ST_DWithin`) ve hibrit (anahtar kelime + kategori + `pgvector` semantik)
 * keşif sorgusunu çalıştırır. Tam ev koordinatı ve kullanıcı PII'si asla döndürülmez.
 */
export async function searchNearbyItems(
  input: DiscoveryQueryInput,
  options?: {
    fallbackCenter?: { lat: number; lng: number };
    injectedAiClient?: GeminiLikeClient | null;
  },
): Promise<DiscoverySearchResult> {
  const rawCenter = {
    lat:
      input.lat ?? options?.fallbackCenter?.lat ?? DEFAULT_DISCOVERY_CENTER.lat,
    lng:
      input.lng ?? options?.fallbackCenter?.lng ?? DEFAULT_DISCOVERY_CENTER.lng,
  };

  // Arama merkezini de istemci yanıtında gizlilik ızgarasına hizala
  const blurredSearchCenter = blurCoordinates(
    rawCenter,
    DEFAULT_PRIVACY_RADIUS_METERS,
  );

  const radiusMeters = input.radiusMeters;
  const queryText = input.q?.trim() || null;
  const decodedCursor = decodeDiscoveryCursor(input.cursor);

  const queryEmbedding = queryText
    ? await generateQueryEmbedding768(queryText, options?.injectedAiClient)
    : null;

  const allowedStatuses: ItemStatusValue[] =
    input.status === "AVAILABLE"
      ? ["AVAILABLE"]
      : ["AVAILABLE", "RESERVED", "BORROWED"];

  if (isDatabaseConfigured()) {
    const queryLikePattern = queryText ? `%${queryText}%` : null;
    const queryVecLiteral = queryEmbedding?.pgVectorLiteral ?? null;
    const fetchLimit = Math.min(80, input.limit * 4);

    const statusSql = Prisma.join(
      allowedStatuses.map((s) => Prisma.sql`${s}::item_status`),
    );

    const categoryFilterSql = input.category
      ? Prisma.sql`AND i."category" = ${input.category}::item_category`
      : Prisma.empty;

    const sharingTypeFilterSql = input.sharingType
      ? Prisma.sql`AND i."sharing_type" = ${input.sharingType}::item_sharing_type`
      : Prisma.empty;

    const cursorFilterSql =
      decodedCursor && input.sort === "newest" && !queryText
        ? Prisma.sql`AND (i."created_at", i."id") < (${new Date(decodedCursor.createdAt)}::timestamptz, ${decodedCursor.id}::uuid)`
        : Prisma.empty;

    const semanticSelectSql = queryVecLiteral
      ? Prisma.sql`CASE WHEN i."embedding" IS NOT NULL THEN GREATEST(0, 1 - (i."embedding" <=> ${queryVecLiteral}::vector)) ELSE 0 END`
      : Prisma.sql`0::float8`;

    const textMatchFilterSql =
      queryText && queryLikePattern && queryVecLiteral
        ? Prisma.sql`AND (
            i."title" ILIKE ${queryLikePattern}
            OR i."description" ILIKE ${queryLikePattern}
            OR array_to_string(i."ai_generated_tags", ' ') ILIKE ${queryLikePattern}
            OR COALESCE(i."neighborhood_name", '') ILIKE ${queryLikePattern}
            OR (i."embedding" IS NOT NULL AND (1 - (i."embedding" <=> ${queryVecLiteral}::vector)) >= 0.16)
          )`
        : Prisma.empty;

    const orderBySql =
      input.sort === "distance"
        ? Prisma.sql`ORDER BY distance_meters ASC, i."created_at" DESC, i."id" DESC`
        : input.sort === "newest" || !queryText
          ? Prisma.sql`ORDER BY i."created_at" DESC, i."id" DESC`
          : Prisma.sql`ORDER BY semantic_score DESC, distance_meters ASC, i."created_at" DESC, i."id" DESC`;

    const rows = await prisma.$queryRaw<RawPostgisDiscoveryRow[]>`
      SELECT
        i."id",
        i."title",
        i."description",
        i."category"::text AS category,
        i."condition"::text AS condition,
        i."sharing_type"::text AS sharing_type,
        i."status"::text AS status,
        i."max_borrow_days",
        i."ai_generated_tags",
        i."neighborhood_name",
        i."approx_lat",
        i."approx_lng",
        i."approx_radius_meters",
        i."created_at",
        u."id" AS owner_id,
        u."display_name" AS owner_display_name,
        u."trust_score" AS owner_trust_score,
        u."completed_shares_count" AS owner_completed_shares,
        u."verification_level"::text AS owner_verification_level,
        u."avg_response_minutes" AS owner_avg_response_minutes,
        u."district_name" AS owner_district_name,
        u."city_name" AS owner_city_name,
        img."id" AS image_id,
        img."public_url" AS image_public_url,
        img."alt_text" AS image_alt_text,
        img."width" AS image_width,
        img."height" AS image_height,
        ST_Distance(
          i."approx_location",
          ST_SetSRID(ST_MakePoint(${rawCenter.lng}, ${rawCenter.lat}), 4326)::geography
        ) AS distance_meters,
        ${semanticSelectSql} AS semantic_score,
        COUNT(*) OVER() AS total_count
      FROM "items" i
      INNER JOIN "users" u ON u."id" = i."owner_id"
      LEFT JOIN LATERAL (
        SELECT im."id", im."public_url", im."alt_text", im."width", im."height"
        FROM "item_images" im
        WHERE im."item_id" = i."id"
        ORDER BY im."is_primary" DESC, im."sort_order" ASC
        LIMIT 1
      ) img ON TRUE
      WHERE i."status" IN (${statusSql})
        AND i."approx_location" IS NOT NULL
        AND ST_DWithin(
          i."approx_location",
          ST_SetSRID(ST_MakePoint(${rawCenter.lng}, ${rawCenter.lat}), 4326)::geography,
          ${radiusMeters}
        )
        ${categoryFilterSql}
        ${sharingTypeFilterSql}
        ${textMatchFilterSql}
        ${cursorFilterSql}
      ${orderBySql}
      LIMIT ${fetchLimit}
    `;

    const scored = rows.map((row) => {
      const tags = row.ai_generated_tags ?? [];
      const keywordScore = queryText
        ? computeTurkishKeywordScore(queryText, {
            title: row.title,
            description: row.description,
            category: row.category,
            tags,
            neighborhoodName: row.neighborhood_name,
          })
        : 0;
      const semanticScore = Number(row.semantic_score) || 0;
      const distanceMeters = Math.max(0, Number(row.distance_meters) || 0);
      const distanceScore = Math.max(0, 1 - distanceMeters / radiusMeters);

      const relevanceScore = queryText
        ? Number(
            (
              semanticScore * 0.5 +
              keywordScore * 0.4 +
              distanceScore * 0.1
            ).toFixed(4),
          )
        : Number(distanceScore.toFixed(4));

      const matchType: DiscoveryItemCard["matchType"] = !queryText
        ? "nearby"
        : keywordScore >= 0.35 && semanticScore >= 0.2
          ? "hybrid"
          : keywordScore >= 0.35
            ? "keyword"
            : "semantic";

      const card: DiscoveryItemCard = {
        id: row.id,
        title: row.title,
        descriptionSnippet: buildDescriptionSnippet(row.description),
        category: row.category,
        condition: row.condition,
        sharingType: row.sharing_type,
        status: row.status,
        maxBorrowDays: row.max_borrow_days,
        aiGeneratedTags: tags,
        neighborhoodName: row.neighborhood_name,
        districtName: row.owner_district_name,
        cityName: row.owner_city_name,
        neighborhoodLabel: formatPublicNeighborhoodLabel({
          neighborhoodName: row.neighborhood_name,
          districtName: row.owner_district_name,
          cityName: row.owner_city_name,
          approxRadiusMeters: row.approx_radius_meters,
        }),
        distanceBucketMeters: roundDistanceForPrivacy(distanceMeters),
        distanceLabel: formatApproximateDistanceLabel(distanceMeters),
        mapZone: buildPrivacySafeMapZone(
          row.approx_lat,
          row.approx_lng,
          row.approx_radius_meters,
        ),
        primaryImage:
          row.image_id && row.image_public_url
            ? {
                id: row.image_id,
                publicUrl: row.image_public_url,
                altText: row.image_alt_text ?? row.title,
                width: row.image_width,
                height: row.image_height,
              }
            : null,
        owner: {
          id: row.owner_id,
          displayName: row.owner_display_name,
          trustScore: row.owner_trust_score,
          completedSharesCount: row.owner_completed_shares,
          verificationLevel: row.owner_verification_level,
          avgResponseMinutes: row.owner_avg_response_minutes,
          primaryBadgeLabel: resolvePrimaryTrustBadgeLabel({
            verificationLevel: row.owner_verification_level,
            trustScore: row.owner_trust_score,
            completedSharesCount: row.owner_completed_shares,
            avgResponseMinutes: row.owner_avg_response_minutes,
          }),
        },
        matchType,
        relevanceScore,
        createdAtIso: new Date(row.created_at).toISOString(),
      };

      return { card, distanceMeters };
    });

    if (queryText && input.sort === "relevance") {
      scored.sort((a, b) => {
        if (b.card.relevanceScore !== a.card.relevanceScore) {
          return b.card.relevanceScore - a.card.relevanceScore;
        }
        return a.distanceMeters - b.distanceMeters;
      });
    }

    const startIndex =
      decodedCursor && (input.sort !== "newest" || Boolean(queryText))
        ? Math.min(scored.length, decodedCursor.offsetRank ?? 0)
        : 0;

    const sliced = scored.slice(startIndex, startIndex + input.limit + 1);
    const hasMore = sliced.length > input.limit;
    const pageCards = sliced.slice(0, input.limit).map((entry) => entry.card);
    const lastCard = pageCards[pageCards.length - 1];

    const nextCursor =
      hasMore && lastCard
        ? encodeDiscoveryCursor({
            id: lastCard.id,
            createdAt: lastCard.createdAtIso,
            offsetRank: startIndex + pageCards.length,
          })
        : null;

    const totalInRadius = rows.length > 0 ? Number(rows[0]!.total_count) : 0;

    return {
      items: pageCards,
      nextCursor,
      hasMore,
      totalInRadius,
      appliedFilters: {
        q: queryText,
        category: input.category ?? null,
        sharingType: input.sharingType ?? null,
        status: input.status,
        radiusMeters,
        sort: input.sort,
      },
      searchCenter: {
        lat: blurredSearchCenter.approxLat,
        lng: blurredSearchCenter.approxLng,
        radiusMeters,
      },
      searchMode: "postgis-pgvector",
      queryEmbeddingProvider: queryEmbedding?.provider,
    };
  }

  // Yerel geliştirme & test deposu (PostGIS ST_DWithin + pgvector hibrit davranışının birebir karşılığı)
  const state = getLocalDevState();
  const candidates: Array<{
    card: DiscoveryItemCard;
    distanceMeters: number;
    createdAtMs: number;
  }> = [];

  for (const item of state.items.values()) {
    if (!allowedStatuses.includes(item.status)) {
      continue;
    }
    if (input.category && item.category !== input.category) {
      continue;
    }
    if (input.sharingType && item.sharingType !== input.sharingType) {
      continue;
    }

    const owner = state.users.get(item.ownerId);
    if (!owner) {
      continue;
    }

    const itemLat =
      item.approxLat ?? owner.approxLat ?? DEFAULT_DISCOVERY_CENTER.lat;
    const itemLng =
      item.approxLng ?? owner.approxLng ?? DEFAULT_DISCOVERY_CENTER.lng;
    const itemRadius =
      item.approxRadiusMeters ??
      owner.approxRadiusMeters ??
      DEFAULT_PRIVACY_RADIUS_METERS;

    const distanceMeters = calculateHaversineDistanceMeters(rawCenter, {
      lat: itemLat,
      lng: itemLng,
    });

    if (distanceMeters > radiusMeters) {
      continue;
    }

    const tags = item.aiGeneratedTags ?? [];
    const keywordScore = queryText
      ? computeTurkishKeywordScore(queryText, {
          title: item.title,
          description: item.description,
          category: item.category,
          tags,
          neighborhoodName: item.neighborhoodName ?? owner.neighborhoodName,
        })
      : 0;

    let semanticScore = 0;
    if (queryText && queryEmbedding) {
      const itemVec =
        item.embedding ??
        buildDeterministicSemanticVector768(
          `${item.title} ${item.description} ${ITEM_CATEGORY_LABELS[item.category]} ${tags.join(" ")}`,
        );
      semanticScore = computeCosineSimilarity(queryEmbedding.values, itemVec);
    }

    if (queryText && keywordScore < 0.2 && semanticScore < 0.22) {
      continue;
    }

    const distanceScore = Math.max(0, 1 - distanceMeters / radiusMeters);
    const relevanceScore = queryText
      ? Number(
          (
            semanticScore * 0.45 +
            keywordScore * 0.45 +
            distanceScore * 0.1
          ).toFixed(4),
        )
      : Number(distanceScore.toFixed(4));

    const matchType: DiscoveryItemCard["matchType"] = !queryText
      ? "nearby"
      : keywordScore >= 0.35 && semanticScore >= 0.2
        ? "hybrid"
        : keywordScore >= 0.35
          ? "keyword"
          : "semantic";

    const neighborhoodName =
      item.neighborhoodName ?? owner.neighborhoodName ?? null;
    const districtName = item.districtName ?? owner.districtName ?? null;
    const cityName = item.cityName ?? owner.cityName ?? null;

    candidates.push({
      distanceMeters,
      createdAtMs: item.createdAt.getTime(),
      card: {
        id: item.id,
        title: item.title,
        descriptionSnippet: buildDescriptionSnippet(item.description),
        category: item.category,
        condition: item.condition,
        sharingType: item.sharingType,
        status: item.status,
        maxBorrowDays: item.maxBorrowDays,
        aiGeneratedTags: tags,
        neighborhoodName,
        districtName,
        cityName,
        neighborhoodLabel: formatPublicNeighborhoodLabel({
          neighborhoodName,
          districtName,
          cityName,
          approxRadiusMeters: itemRadius,
        }),
        distanceBucketMeters: roundDistanceForPrivacy(distanceMeters),
        distanceLabel: formatApproximateDistanceLabel(distanceMeters),
        mapZone: buildPrivacySafeMapZone(itemLat, itemLng, itemRadius),
        primaryImage: item.primaryImage
          ? {
              id: item.primaryImage.id,
              publicUrl: item.primaryImage.publicUrl,
              altText: item.primaryImage.altText,
              width: item.primaryImage.width,
              height: item.primaryImage.height,
            }
          : null,
        owner: {
          id: owner.id,
          displayName: owner.displayName,
          trustScore: owner.trustScore,
          completedSharesCount: owner.completedSharesCount,
          verificationLevel: owner.verificationLevel,
          avgResponseMinutes: owner.avgResponseMinutes,
          primaryBadgeLabel: resolvePrimaryTrustBadgeLabel(owner),
        },
        matchType,
        relevanceScore,
        createdAtIso: item.createdAt.toISOString(),
      },
    });
  }

  candidates.sort((a, b) => {
    if (input.sort === "distance") {
      if (a.distanceMeters !== b.distanceMeters) {
        return a.distanceMeters - b.distanceMeters;
      }
      return b.createdAtMs - a.createdAtMs;
    }

    if (input.sort === "newest" || !queryText) {
      if (b.createdAtMs !== a.createdAtMs) {
        return b.createdAtMs - a.createdAtMs;
      }
      return b.card.id.localeCompare(a.card.id);
    }

    if (b.card.relevanceScore !== a.card.relevanceScore) {
      return b.card.relevanceScore - a.card.relevanceScore;
    }
    if (a.distanceMeters !== b.distanceMeters) {
      return a.distanceMeters - b.distanceMeters;
    }
    return b.createdAtMs - a.createdAtMs;
  });

  const totalInRadius = candidates.length;

  let filteredCandidates = candidates;
  let startIndex = 0;

  if (decodedCursor) {
    if (input.sort === "newest" && !queryText) {
      const cursorMs = new Date(decodedCursor.createdAt).getTime();
      filteredCandidates = candidates.filter(
        (c) =>
          c.createdAtMs < cursorMs ||
          (c.createdAtMs === cursorMs && c.card.id < decodedCursor.id),
      );
    } else if (typeof decodedCursor.offsetRank === "number") {
      startIndex = Math.min(candidates.length, decodedCursor.offsetRank);
    } else {
      const idx = candidates.findIndex((c) => c.card.id === decodedCursor.id);
      if (idx >= 0) {
        startIndex = idx + 1;
      }
    }
  }

  const pageSlice = filteredCandidates.slice(
    startIndex,
    startIndex + input.limit + 1,
  );
  const hasMore = pageSlice.length > input.limit;
  const pageCards = pageSlice.slice(0, input.limit).map((c) => c.card);
  const lastCard = pageCards[pageCards.length - 1];

  const nextCursor =
    hasMore && lastCard
      ? encodeDiscoveryCursor({
          id: lastCard.id,
          createdAt: lastCard.createdAtIso,
          offsetRank: startIndex + pageCards.length,
        })
      : null;

  return {
    items: pageCards,
    nextCursor,
    hasMore,
    totalInRadius,
    appliedFilters: {
      q: queryText,
      category: input.category ?? null,
      sharingType: input.sharingType ?? null,
      status: input.status,
      radiusMeters,
      sort: input.sort,
    },
    searchCenter: {
      lat: blurredSearchCenter.approxLat,
      lng: blurredSearchCenter.approxLng,
      radiusMeters,
    },
    searchMode: "local-hybrid",
    queryEmbeddingProvider: queryEmbedding?.provider,
  };
}
