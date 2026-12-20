import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import {
  buildDeterministicSemanticVector768,
  computeCosineSimilarity,
  generateItemEmbedding768,
  type GeminiLikeClient,
} from "@/lib/ai/gemini-item-service";
import {
  getLocalDevState,
  type LocalNeedOfferRecord,
  type LocalNeedRequestRecord,
} from "@/lib/auth/local-dev-store";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import {
  DEFAULT_DISCOVERY_CENTER,
  DEFAULT_DISCOVERY_NEIGHBORHOOD,
} from "@/lib/discovery/discovery-service";
import { createNotification } from "@/lib/notifications/notification-service";
import { prisma } from "@/lib/prisma";
import {
  blurCoordinates,
  calculateHaversineDistanceMeters,
  containsExactStreetAddress,
  DEFAULT_PRIVACY_RADIUS_METERS,
  formatApproximateDistanceLabel,
  formatPublicNeighborhoodLabel,
  roundDistanceForPrivacy,
} from "@/lib/security/location-privacy";
import { sanitizeUserPlainText } from "@/lib/security/safe-text";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type {
  ItemCategoryValue,
  NeedRequestStatusValue,
  NeedUrgencyValue,
} from "@/lib/validations/enums";
import {
  createNeedFormSchema,
  needFeedQuerySchema,
  offerNeedHelpSchema,
  updateNeedStatusSchema,
  type CreateNeedFormInput,
  type NeedFeedQueryInput,
  type OfferNeedHelpInput,
  type UpdateNeedStatusInput,
} from "@/lib/validations/needs";

export const DEFAULT_AI_MATCH_RADIUS_METERS = 2000;
export const MAX_AI_MATCH_RADIUS_METERS = 3000;
export const MAX_MATCH_NOTIFICATIONS_PER_NEED = 5;
export const MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY = 3;
export const AI_MATCH_MIN_SCORE = 0.28;

export interface NeedMatchedItemPreview {
  itemId: string;
  itemTitle: string;
  itemCategory: ItemCategoryValue;
  ownerId: string;
  ownerDisplayName: string;
  neighborhoodLabel: string;
  distanceBucketMeters: number;
  distanceLabel: string;
  semanticScore: number;
  combinedScore: number;
  notified: boolean;
  skipReason?: "spam-cap" | "duplicate-owner" | "limit-reached";
}

export interface NeedOfferView {
  id: string;
  needRequestId: string;
  helperId: string;
  helperDisplayName: string;
  helperTrustScore: number;
  itemId: string | null;
  itemTitle: string | null;
  message: string | null;
  createdAtIso: string;
}

export interface NeedRequestCardView {
  id: string;
  requesterId: string;
  requesterDisplayName: string;
  requesterTrustScore: number;
  title: string;
  description: string;
  category: ItemCategoryValue;
  urgency: NeedUrgencyValue;
  status: NeedRequestStatusValue;
  neededFromIso: string | null;
  neededUntilIso: string | null;
  neighborhoodName: string | null;
  neighborhoodLabel: string;
  distanceBucketMeters: number;
  distanceLabel: string;
  offersCount: number;
  offers: NeedOfferView[];
  viewerHasOffered: boolean;
  viewerIsRequester: boolean;
  viewerMatchingItems: Array<{
    id: string;
    title: string;
    category: ItemCategoryValue;
    matchScore: number;
  }>;
  createdAtIso: string;
}

export interface CreateNeedWithMatchesResult {
  ok: true;
  needRequest: NeedRequestCardView;
  matchedItems: NeedMatchedItemPreview[];
  notificationsDispatched: number;
  embeddingProvider: "gemini-embedding" | "local-semantic-fallback";
  matchRadiusMeters: number;
}

export interface NeedMutationError {
  ok: false;
  code:
    | "VALIDATION_ERROR"
    | "PRIVACY_VIOLATION"
    | "NOT_FOUND"
    | "FORBIDDEN"
    | "DUPLICATE_OFFER"
    | "INVALID_STATE";
  message: string;
  fieldErrors?: Record<string, string>;
}

export interface PostgisNeedMatchSqlSpec {
  usesStDWithin: true;
  usesPgVectorCosine: true;
  maxRadiusMeters: number;
  excludesRequester: true;
  availableOnly: true;
  sqlPreview: string;
}

/**
 * Yeni açılan ihtiyaç ilanını yakındaki `AVAILABLE` eşyalarla
 * PostGIS `ST_DWithin` + `pgvector` kosinüs benzerliği üzerinden eşleştiren SQL şablonu.
 * Mahalle yarıçapı dışındaki hiçbir kayıt sorgulanmaz veya sızdırılmaz.
 */
export function buildPostgisNeedMatchSqlSpec(
  radiusMeters = DEFAULT_AI_MATCH_RADIUS_METERS,
): PostgisNeedMatchSqlSpec {
  const safeRadius = Math.min(
    Math.max(radiusMeters, 500),
    MAX_AI_MATCH_RADIUS_METERS,
  );

  const sqlPreview = [
    `SELECT i.id, i.title, i.category, i.owner_id, i.neighborhood_name,`,
    `       u.display_name AS owner_display_name,`,
    `       ST_Distance(i.approx_location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography) AS distance_meters,`,
    `       GREATEST(0, 1 - (i.embedding <=> $need_vec::vector)) AS semantic_score`,
    `FROM items i`,
    `INNER JOIN users u ON u.id = i.owner_id`,
    `WHERE i.status = 'AVAILABLE'`,
    `  AND u.is_active = true`,
    `  AND i.owner_id <> $requester_id::uuid`,
    `  AND i.approx_location IS NOT NULL`,
    `  AND i.embedding IS NOT NULL`,
    `  AND ST_DWithin(i.approx_location, ST_SetSRID(ST_MakePoint($lng, $lat), 4326)::geography, ${safeRadius})`,
    `ORDER BY (GREATEST(0, 1 - (i.embedding <=> $need_vec::vector)) * 0.75 + CASE WHEN i.category = $category::item_category THEN 0.25 ELSE 0 END) DESC`,
    `LIMIT 15`,
  ].join("\n");

  return {
    usesStDWithin: true,
    usesPgVectorCosine: true,
    maxRadiusMeters: safeRadius,
    excludesRequester: true,
    availableOnly: true,
    sqlPreview,
  };
}

function tokenizeTurkish(text: string): string[] {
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
    "hafta",
    "sonu",
    "gün",
    "gun",
    "var",
  ]);
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü\s-]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !stopWords.has(token));
}

function computeKeywordOverlapScore(needText: string, itemText: string): number {
  const needTokens = tokenizeTurkish(needText);
  if (needTokens.length === 0) return 0;
  const hay = itemText.toLocaleLowerCase("tr-TR");
  let hits = 0;
  for (const token of needTokens) {
    const stem = token.length >= 5 ? token.slice(0, 5) : token;
    if (hay.includes(token) || hay.includes(stem)) {
      hits += 1;
    }
  }
  return Math.min(1, hits / Math.min(needTokens.length, 4));
}

async function countRecentAiMatchNotifications(
  recipientUserId: string,
  now = new Date(),
): Promise<number> {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  if (isDatabaseConfigured()) {
    return prisma.notification.count({
      where: {
        userId: recipientUserId,
        type: "NEED_MATCH_SUGGESTION",
        createdAt: { gte: since },
      },
    });
  }

  const state = getLocalDevState();
  let count = 0;
  for (const notif of state.notifications.values()) {
    if (
      notif.userId === recipientUserId &&
      notif.type === "NEED_MATCH_SUGGESTION" &&
      notif.createdAt.getTime() >= since.getTime()
    ) {
      count += 1;
    }
  }
  return count;
}

/**
 * Yeni açılan ihtiyaç ilanını yakındaki `AVAILABLE` eşyalarla semantik olarak eşleştirir
 * ve spam sınırları dahilinde komşulara `NEED_MATCH_SUGGESTION` bildirimi gönderir.
 */
export async function matchNeedRequestWithNearbyItems(params: {
  needId: string;
  requesterId: string;
  requesterDisplayName: string;
  title: string;
  description: string;
  category: ItemCategoryValue;
  approxLat: number;
  approxLng: number;
  embeddingValues: number[];
  pgVectorLiteral: string;
  radiusMeters?: number;
  dispatchNotifications?: boolean;
}): Promise<{
  matchedItems: NeedMatchedItemPreview[];
  notificationsDispatched: number;
  matchRadiusMeters: number;
}> {
  const safeRadius = Math.min(
    Math.max(params.radiusMeters ?? DEFAULT_AI_MATCH_RADIUS_METERS, 500),
    MAX_AI_MATCH_RADIUS_METERS,
  );
  const needText = `${params.title} ${params.description}`;

  interface RawCandidate {
    itemId: string;
    itemTitle: string;
    itemDescription: string;
    itemTags: string[];
    itemCategory: ItemCategoryValue;
    ownerId: string;
    ownerDisplayName: string;
    neighborhoodName: string | null;
    districtName: string | null;
    cityName: string | null;
    distanceMeters: number;
    semanticScore: number;
  }

  const candidates: RawCandidate[] = [];

  if (isDatabaseConfigured()) {
    try {
      const rows = await prisma.$queryRaw<
        Array<{
          id: string;
          title: string;
          description: string;
          ai_generated_tags: string[] | null;
          category: ItemCategoryValue;
          owner_id: string;
          owner_display_name: string;
          neighborhood_name: string | null;
          district_name: string | null;
          city_name: string | null;
          distance_meters: number;
          semantic_score: number;
        }>
      >(Prisma.sql`
        SELECT
          i.id,
          i.title,
          i.description,
          i.ai_generated_tags,
          i.category,
          i.owner_id,
          u.display_name AS owner_display_name,
          i.neighborhood_name,
          u.district_name,
          u.city_name,
          ST_Distance(
            i.approx_location,
            ST_SetSRID(ST_MakePoint(${params.approxLng}, ${params.approxLat}), 4326)::geography
          ) AS distance_meters,
          CASE
            WHEN i.embedding IS NOT NULL
              THEN GREATEST(0, 1 - (i.embedding <=> ${params.pgVectorLiteral}::vector))
            ELSE 0
          END AS semantic_score
        FROM items i
        INNER JOIN users u ON u.id = i.owner_id
        WHERE i.status = 'AVAILABLE'
          AND u.is_active = true
          AND i.owner_id <> ${params.requesterId}::uuid
          AND i.approx_location IS NOT NULL
          AND ST_DWithin(
            i.approx_location,
            ST_SetSRID(ST_MakePoint(${params.approxLng}, ${params.approxLat}), 4326)::geography,
            ${safeRadius}
          )
        ORDER BY semantic_score DESC
        LIMIT 25
      `);

      for (const row of rows) {
        candidates.push({
          itemId: row.id,
          itemTitle: row.title,
          itemDescription: row.description,
          itemTags: row.ai_generated_tags ?? [],
          itemCategory: row.category,
          ownerId: row.owner_id,
          ownerDisplayName: row.owner_display_name,
          neighborhoodName: row.neighborhood_name,
          districtName: row.district_name,
          cityName: row.city_name,
          distanceMeters: Number(row.distance_meters ?? 0),
          semanticScore: Number(row.semantic_score ?? 0),
        });
      }
    } catch {
      // pgvector/PostGIS henüz seed edilmemişse güvenli şekilde boş liste döner
    }
  } else {
    const state = getLocalDevState();
    for (const item of state.items.values()) {
      if (item.status !== "AVAILABLE" || item.ownerId === params.requesterId) {
        continue;
      }
      const owner = state.users.get(item.ownerId);
      if (!owner) continue;

      const itemLat = item.approxLat ?? owner.approxLat;
      const itemLng = item.approxLng ?? owner.approxLng;
      if (itemLat == null || itemLng == null) continue;

      const distanceMeters = calculateHaversineDistanceMeters(
        { lat: params.approxLat, lng: params.approxLng },
        { lat: itemLat, lng: itemLng },
      );

      // Güvenlik kuralı: Mahalle yarıçapı dışındaki hiçbir eşya eşleştirme kapsamına alınmaz
      if (distanceMeters > safeRadius) {
        continue;
      }

      const itemVec =
        item.embedding && item.embedding.length === 768
          ? item.embedding
          : buildDeterministicSemanticVector768(
              `${item.title} ${ITEM_CATEGORY_LABELS[item.category]} ${item.description} ${(item.aiGeneratedTags ?? []).join(" ")}`,
            );

      const semanticScore = computeCosineSimilarity(
        params.embeddingValues,
        itemVec,
      );

      candidates.push({
        itemId: item.id,
        itemTitle: item.title,
        itemDescription: item.description,
        itemTags: item.aiGeneratedTags ?? [],
        itemCategory: item.category,
        ownerId: item.ownerId,
        ownerDisplayName: owner.displayName,
        neighborhoodName: item.neighborhoodName ?? owner.neighborhoodName,
        districtName: item.districtName ?? owner.districtName,
        cityName: item.cityName ?? owner.cityName,
        distanceMeters,
        semanticScore,
      });
    }
  }

  const scored = candidates
    .map((c) => {
      const categoryBoost = c.itemCategory === params.category ? 0.22 : 0;
      const keywordBoost =
        computeKeywordOverlapScore(
          needText,
          `${c.itemTitle} ${c.itemDescription} ${c.itemTags.join(" ")}`,
        ) * 0.35;
      const proximityBoost = Math.max(0, 1 - c.distanceMeters / safeRadius) * 0.08;
      const combinedScore = Math.min(
        1,
        Number(
          (c.semanticScore * 0.65 + categoryBoost + keywordBoost + proximityBoost).toFixed(3),
        ),
      );
      return { ...c, combinedScore };
    })
    .filter((c) => c.combinedScore >= AI_MATCH_MIN_SCORE)
    .sort((a, b) => b.combinedScore - a.combinedScore);

  const matchedItems: NeedMatchedItemPreview[] = [];
  const notifiedOwnerIds = new Set<string>();
  let notificationsDispatched = 0;

  for (const match of scored.slice(0, 10)) {
    const distanceBucketMeters = roundDistanceForPrivacy(match.distanceMeters);
    const distanceLabel = formatApproximateDistanceLabel(match.distanceMeters);
    const neighborhoodLabel = formatPublicNeighborhoodLabel({
      neighborhoodName: match.neighborhoodName,
      districtName: match.districtName,
      cityName: match.cityName,
    });

    let notified = false;
    let skipReason: NeedMatchedItemPreview["skipReason"];

    if (params.dispatchNotifications !== false) {
      if (notifiedOwnerIds.has(match.ownerId)) {
        skipReason = "duplicate-owner";
      } else if (notificationsDispatched >= MAX_MATCH_NOTIFICATIONS_PER_NEED) {
        skipReason = "limit-reached";
      } else {
        const recentCount = await countRecentAiMatchNotifications(match.ownerId);
        if (recentCount >= MAX_AI_MATCH_NOTIFICATIONS_PER_RECIPIENT_PER_DAY) {
          skipReason = "spam-cap";
        } else {
          await createNotification({
            userId: match.ownerId,
            type: "NEED_MATCH_SUGGESTION",
            title: `Yakınında eşleşme önerisi: ${params.title}`,
            body: `${params.requesterDisplayName} (${distanceLabel}) "${params.title}" arıyor. "${match.itemTitle}" eşyanla tek tıkla destek olabilirsin.`,
            href: `/ihtiyaclar#need-${params.needId}`,
          });
          notifiedOwnerIds.add(match.ownerId);
          notificationsDispatched += 1;
          notified = true;
        }
      }
    }

    matchedItems.push({
      itemId: match.itemId,
      itemTitle: match.itemTitle,
      itemCategory: match.itemCategory,
      ownerId: match.ownerId,
      ownerDisplayName: match.ownerDisplayName,
      neighborhoodLabel,
      distanceBucketMeters,
      distanceLabel,
      semanticScore: Number(match.semanticScore.toFixed(3)),
      combinedScore: match.combinedScore,
      notified,
      skipReason,
    });
  }

  return {
    matchedItems,
    notificationsDispatched,
    matchRadiusMeters: safeRadius,
  };
}

/**
 * Yeni "İhtiyacım Var" (`NeedRequest`) ilanı oluşturur, 768 boyutlu semantik vektör üretir,
 * konumu bulanıklaştırır ve yakındaki eşyalarla AI eşleştirme akışını çalıştırır.
 */
export async function createNeedRequestWithAiMatching(
  params: {
    requesterId: string;
    requesterDisplayName: string;
    requesterTrustScore?: number;
    fallbackCenter?: { lat: number; lng: number } | null;
    fallbackNeighborhood?: {
      neighborhoodName: string | null;
      districtName: string | null;
      cityName: string | null;
    };
    input: CreateNeedFormInput;
    matchRadiusMeters?: number;
  },
  injectedClient?: GeminiLikeClient | null,
): Promise<CreateNeedWithMatchesResult | NeedMutationError> {
  const parsed = createNeedFormSchema.safeParse(params.input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Lütfen ihtiyaç ilanı bilgilerini kontrol edin.",
      fieldErrors,
    };
  }

  const data = parsed.data;
  const safeTitle = sanitizeUserPlainText(data.title, {
    allowNewlines: false,
    maxLength: 140,
  });
  const safeDescription = sanitizeUserPlainText(data.description, {
    allowNewlines: true,
    maxLength: 2000,
  });

  if (
    containsExactStreetAddress(safeTitle) ||
    containsExactStreetAddress(safeDescription)
  ) {
    return {
      ok: false,
      code: "PRIVACY_VIOLATION",
      message:
        "Gizliliğiniz için ihtiyaç başlığı veya açıklamasında açık sokak, apartman ya da daire numarası paylaşmayın.",
      fieldErrors: {
        description:
          "Tam ev adresi yerine yalnızca mahalle adı belirtmeniz yeterlidir.",
      },
    };
  }

  const rawLat =
    data.approxLat ??
    params.fallbackCenter?.lat ??
    DEFAULT_DISCOVERY_CENTER.lat;
  const rawLng =
    data.approxLng ??
    params.fallbackCenter?.lng ??
    DEFAULT_DISCOVERY_CENTER.lng;

  const blurred = blurCoordinates(
    { lat: rawLat, lng: rawLng },
    Math.max(data.approxRadiusMeters ?? DEFAULT_PRIVACY_RADIUS_METERS, 300),
  );

  const neighborhoodName =
    data.neighborhoodName ||
    params.fallbackNeighborhood?.neighborhoodName ||
    DEFAULT_DISCOVERY_NEIGHBORHOOD.neighborhoodName;
  const districtName =
    data.districtName ||
    params.fallbackNeighborhood?.districtName ||
    DEFAULT_DISCOVERY_NEIGHBORHOOD.districtName;
  const cityName =
    data.cityName ||
    params.fallbackNeighborhood?.cityName ||
    DEFAULT_DISCOVERY_NEIGHBORHOOD.cityName;

  const embedding = await generateItemEmbedding768(
    {
      title: safeTitle,
      description: safeDescription,
      category: data.category,
    },
    injectedClient,
  );

  const now = new Date();
  const expiresAt =
    data.neededUntil ?? new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

  let createdId: string;
  let createdAt = now;

  if (isDatabaseConfigured()) {
    const created = await prisma.needRequest.create({
      data: {
        requesterId: params.requesterId,
        title: safeTitle,
        description: safeDescription,
        category: data.category,
        urgency: data.urgency,
        status: "OPEN",
        neededFrom: data.neededFrom ?? null,
        neededUntil: data.neededUntil ?? null,
        neighborhoodName,
        approxLat: blurred.approxLat,
        approxLng: blurred.approxLng,
        approxRadiusMeters: blurred.approxRadiusMeters,
        expiresAt,
      },
    });
    createdId = created.id;
    createdAt = created.createdAt;

    // PostGIS approx_location ve pgvector embedding alanlarını güncelle
    await prisma.$executeRaw(Prisma.sql`
      UPDATE need_requests
      SET approx_location = ST_SetSRID(ST_MakePoint(${blurred.approxLng}, ${blurred.approxLat}), 4326)::geography,
          embedding = ${embedding.pgVectorLiteral}::vector
      WHERE id = ${created.id}::uuid
    `);
  } else {
    const state = getLocalDevState();
    createdId = randomUUID();
    const record: LocalNeedRequestRecord = {
      id: createdId,
      requesterId: params.requesterId,
      title: safeTitle,
      description: safeDescription,
      category: data.category,
      urgency: data.urgency,
      status: "OPEN",
      neededFrom: data.neededFrom ?? null,
      neededUntil: data.neededUntil ?? null,
      neighborhoodName,
      districtName,
      cityName,
      approxLat: blurred.approxLat,
      approxLng: blurred.approxLng,
      approxRadiusMeters: blurred.approxRadiusMeters,
      embedding: embedding.values,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };
    state.needRequests.set(createdId, record);
  }

  const matchOutcome = await matchNeedRequestWithNearbyItems({
    needId: createdId,
    requesterId: params.requesterId,
    requesterDisplayName: params.requesterDisplayName,
    title: safeTitle,
    description: safeDescription,
    category: data.category,
    approxLat: blurred.approxLat,
    approxLng: blurred.approxLng,
    embeddingValues: embedding.values,
    pgVectorLiteral: embedding.pgVectorLiteral,
    radiusMeters: params.matchRadiusMeters ?? DEFAULT_AI_MATCH_RADIUS_METERS,
    dispatchNotifications: true,
  });

  const neighborhoodLabel = formatPublicNeighborhoodLabel({
    neighborhoodName,
    districtName,
    cityName,
  });

  const needRequestView: NeedRequestCardView = {
    id: createdId,
    requesterId: params.requesterId,
    requesterDisplayName: params.requesterDisplayName,
    requesterTrustScore: params.requesterTrustScore ?? 5.0,
    title: safeTitle,
    description: safeDescription,
    category: data.category,
    urgency: data.urgency,
    status: "OPEN",
    neededFromIso: data.neededFrom ? data.neededFrom.toISOString() : null,
    neededUntilIso: data.neededUntil ? data.neededUntil.toISOString() : null,
    neighborhoodName,
    neighborhoodLabel,
    distanceBucketMeters: 0,
    distanceLabel: "Mahallende",
    offersCount: 0,
    offers: [],
    viewerHasOffered: false,
    viewerIsRequester: true,
    viewerMatchingItems: [],
    createdAtIso: createdAt.toISOString(),
  };

  return {
    ok: true,
    needRequest: needRequestView,
    matchedItems: matchOutcome.matchedItems,
    notificationsDispatched: matchOutcome.notificationsDispatched,
    embeddingProvider: embedding.provider,
    matchRadiusMeters: matchOutcome.matchRadiusMeters,
  };
}

/**
 * Yakındaki "İhtiyacım Var" ilanlarını listeler; kullanıcının sahip olduğu müsait
 * eşyalarla yerel eşleşme ipuçlarını da kartlara ekler.
 */
export async function listNearbyNeedRequests(params: {
  viewerUserId?: string | null;
  center?: { lat: number; lng: number } | null;
  query?: NeedFeedQueryInput;
}): Promise<{
  needs: NeedRequestCardView[];
  totalInRadius: number;
  appliedRadiusMeters: number;
}> {
  const parsed = needFeedQuerySchema.parse(params.query ?? {});
  const center = params.center ?? DEFAULT_DISCOVERY_CENTER;
  const urgencyRank: Record<NeedUrgencyValue, number> = {
    HIGH: 3,
    MEDIUM: 2,
    LOW: 1,
  };

  if (isDatabaseConfigured()) {
    const [rows, viewerItems] = await Promise.all([
      prisma.needRequest.findMany({
        where: {
          ...(parsed.category ? { category: parsed.category } : {}),
          ...(parsed.urgency ? { urgency: parsed.urgency } : {}),
          ...(parsed.status
            ? { status: parsed.status }
            : { status: { in: ["OPEN", "MATCHED"] } }),
        },
        include: {
          requester: {
            select: {
              id: true,
              displayName: true,
              trustScore: true,
              districtName: true,
              cityName: true,
            },
          },
          offers: {
            include: {
              helper: {
                select: {
                  id: true,
                  displayName: true,
                  trustScore: true,
                },
              },
              item: {
                select: {
                  id: true,
                  title: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: [{ createdAt: "desc" }],
        take: 80,
      }),
      params.viewerUserId
        ? prisma.item.findMany({
            where: {
              ownerId: params.viewerUserId,
              status: "AVAILABLE",
            },
            select: {
              id: true,
              title: true,
              description: true,
              category: true,
              aiGeneratedTags: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const viewerItemVectors = viewerItems.map((it) => ({
      ...it,
      vec: buildDeterministicSemanticVector768(
        `${it.title} ${ITEM_CATEGORY_LABELS[it.category]} ${it.description} ${it.aiGeneratedTags.join(" ")}`,
      ),
    }));

    const withinRadius = rows
      .map((row) => {
        const dist = calculateHaversineDistanceMeters(center, {
          lat: row.approxLat,
          lng: row.approxLng,
        });
        return { row, dist };
      })
      .filter(({ dist }) => dist <= parsed.radiusMeters)
      .sort((a, b) => {
        const uDiff = urgencyRank[b.row.urgency] - urgencyRank[a.row.urgency];
        if (uDiff !== 0) return uDiff;
        return b.row.createdAt.getTime() - a.row.createdAt.getTime();
      });

    const sliced = withinRadius.slice(0, parsed.limit);

    const needs: NeedRequestCardView[] = sliced.map(({ row, dist }) => {
      const needVec = buildDeterministicSemanticVector768(
        `${row.title} ${ITEM_CATEGORY_LABELS[row.category]} ${row.description}`,
      );
      const viewerMatchingItems =
        params.viewerUserId && row.requesterId !== params.viewerUserId
          ? viewerItemVectors
              .map((it) => {
                const sim = computeCosineSimilarity(needVec, it.vec);
                const catBoost = it.category === row.category ? 0.25 : 0;
                const kwBoost =
                  computeKeywordOverlapScore(
                    `${row.title} ${row.description}`,
                    `${it.title} ${it.description}`,
                  ) * 0.35;
                const score = Math.min(1, sim * 0.65 + catBoost + kwBoost);
                return {
                  id: it.id,
                  title: it.title,
                  category: it.category,
                  matchScore: Number(score.toFixed(2)),
                };
              })
              .filter((m) => m.matchScore >= AI_MATCH_MIN_SCORE)
              .sort((a, b) => b.matchScore - a.matchScore)
              .slice(0, 3)
          : [];

      const offers: NeedOfferView[] = row.offers.map((o) => ({
        id: o.id,
        needRequestId: o.needRequestId,
        helperId: o.helperId,
        helperDisplayName: o.helper.displayName,
        helperTrustScore: o.helper.trustScore,
        itemId: o.itemId,
        itemTitle: o.item?.title ?? null,
        message: o.message,
        createdAtIso: o.createdAt.toISOString(),
      }));

      return {
        id: row.id,
        requesterId: row.requesterId,
        requesterDisplayName: row.requester.displayName,
        requesterTrustScore: row.requester.trustScore,
        title: row.title,
        description: row.description,
        category: row.category,
        urgency: row.urgency,
        status: row.status,
        neededFromIso: row.neededFrom ? row.neededFrom.toISOString() : null,
        neededUntilIso: row.neededUntil ? row.neededUntil.toISOString() : null,
        neighborhoodName: row.neighborhoodName,
        neighborhoodLabel: formatPublicNeighborhoodLabel({
          neighborhoodName: row.neighborhoodName,
          districtName: row.requester.districtName,
          cityName: row.requester.cityName,
        }),
        distanceBucketMeters: roundDistanceForPrivacy(dist),
        distanceLabel: formatApproximateDistanceLabel(dist),
        offersCount: offers.length,
        offers,
        viewerHasOffered: Boolean(
          params.viewerUserId &&
            offers.some((o) => o.helperId === params.viewerUserId),
        ),
        viewerIsRequester: row.requesterId === params.viewerUserId,
        viewerMatchingItems,
        createdAtIso: row.createdAt.toISOString(),
      };
    });

    return {
      needs,
      totalInRadius: withinRadius.length,
      appliedRadiusMeters: parsed.radiusMeters,
    };
  }

  // Local dev store
  const state = getLocalDevState();
  const viewerItems = params.viewerUserId
    ? Array.from(state.items.values()).filter(
        (it) =>
          it.ownerId === params.viewerUserId && it.status === "AVAILABLE",
      )
    : [];

  const allOffers = Array.from(state.needOffers.values());

  const withinRadius = Array.from(state.needRequests.values())
    .filter((rec) => {
      if (parsed.category && rec.category !== parsed.category) return false;
      if (parsed.urgency && rec.urgency !== parsed.urgency) return false;
      if (parsed.status) {
        if (rec.status !== parsed.status) return false;
      } else if (rec.status !== "OPEN" && rec.status !== "MATCHED") {
        return false;
      }
      const dist = calculateHaversineDistanceMeters(center, {
        lat: rec.approxLat,
        lng: rec.approxLng,
      });
      return dist <= parsed.radiusMeters;
    })
    .map((rec) => ({
      rec,
      dist: calculateHaversineDistanceMeters(center, {
        lat: rec.approxLat,
        lng: rec.approxLng,
      }),
    }))
    .sort((a, b) => {
      const uDiff = urgencyRank[b.rec.urgency] - urgencyRank[a.rec.urgency];
      if (uDiff !== 0) return uDiff;
      return b.rec.createdAt.getTime() - a.rec.createdAt.getTime();
    });

  const sliced = withinRadius.slice(0, parsed.limit);

  const needs: NeedRequestCardView[] = sliced.map(({ rec, dist }) => {
    const requester = state.users.get(rec.requesterId);
    const needOffers = allOffers
      .filter((o) => o.needRequestId === rec.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((o): NeedOfferView => {
        const helper = state.users.get(o.helperId);
        const linkedItem = o.itemId ? state.items.get(o.itemId) : null;
        return {
          id: o.id,
          needRequestId: o.needRequestId,
          helperId: o.helperId,
          helperDisplayName: helper?.displayName ?? "Komşu",
          helperTrustScore: helper?.trustScore ?? 5.0,
          itemId: o.itemId,
          itemTitle: linkedItem?.title ?? null,
          message: o.message,
          createdAtIso: o.createdAt.toISOString(),
        };
      });

    const viewerMatchingItems =
      params.viewerUserId && rec.requesterId !== params.viewerUserId
        ? viewerItems
            .map((it) => {
              const itemVec =
                it.embedding && it.embedding.length === 768
                  ? it.embedding
                  : buildDeterministicSemanticVector768(
                      `${it.title} ${ITEM_CATEGORY_LABELS[it.category]} ${it.description}`,
                    );
              const sim = computeCosineSimilarity(rec.embedding, itemVec);
              const catBoost = it.category === rec.category ? 0.25 : 0;
              const kwBoost =
                computeKeywordOverlapScore(
                  `${rec.title} ${rec.description}`,
                  `${it.title} ${it.description}`,
                ) * 0.35;
              const score = Math.min(1, sim * 0.65 + catBoost + kwBoost);
              return {
                id: it.id,
                title: it.title,
                category: it.category,
                matchScore: Number(score.toFixed(2)),
              };
            })
            .filter((m) => m.matchScore >= AI_MATCH_MIN_SCORE)
            .sort((a, b) => b.matchScore - a.matchScore)
            .slice(0, 3)
        : [];

    return {
      id: rec.id,
      requesterId: rec.requesterId,
      requesterDisplayName: requester?.displayName ?? "Komşu",
      requesterTrustScore: requester?.trustScore ?? 5.0,
      title: rec.title,
      description: rec.description,
      category: rec.category,
      urgency: rec.urgency,
      status: rec.status,
      neededFromIso: rec.neededFrom ? rec.neededFrom.toISOString() : null,
      neededUntilIso: rec.neededUntil ? rec.neededUntil.toISOString() : null,
      neighborhoodName: rec.neighborhoodName,
      neighborhoodLabel: formatPublicNeighborhoodLabel({
        neighborhoodName: rec.neighborhoodName,
        districtName: rec.districtName,
        cityName: rec.cityName,
      }),
      distanceBucketMeters: roundDistanceForPrivacy(dist),
      distanceLabel: formatApproximateDistanceLabel(dist),
      offersCount: needOffers.length,
      offers: needOffers,
      viewerHasOffered: Boolean(
        params.viewerUserId &&
          needOffers.some((o) => o.helperId === params.viewerUserId),
      ),
      viewerIsRequester: rec.requesterId === params.viewerUserId,
      viewerMatchingItems,
      createdAtIso: rec.createdAt.toISOString(),
    };
  });

  return {
    needs,
    totalInRadius: withinRadius.length,
    appliedRadiusMeters: parsed.radiusMeters,
  };
}

/**
 * Tek tıkla "Bende Var, Paylaşabilirim" yanıtı oluşturur:
 * - İhtiyaç sahibinin kendi ilanına teklif vermesini ve mükerrer teklifleri engeller.
 * - İhtiyaç durumunu `OPEN -> MATCHED` olarak günceller.
 * - İhtiyaç sahibine `NEED_OFFER_RECEIVED` uygulama içi bildirimi gönderir.
 */
export async function offerToFulfillNeed(params: {
  helperId: string;
  helperDisplayName: string;
  helperTrustScore?: number;
  input: OfferNeedHelpInput;
}): Promise<
  | {
      ok: true;
      offer: NeedOfferView;
      updatedStatus: NeedRequestStatusValue;
    }
  | NeedMutationError
> {
  const parsed = offerNeedHelpSchema.safeParse(params.input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message:
        parsed.error.issues[0]?.message ?? "Teklif bilgileri doğrulanamadı.",
    };
  }

  const safeMessage = parsed.data.message
    ? sanitizeUserPlainText(parsed.data.message, {
        allowNewlines: false,
        maxLength: 500,
      })
    : "Bende var, memnuniyetle paylaşabilirim!";

  if (isDatabaseConfigured()) {
    const need = await prisma.needRequest.findUnique({
      where: { id: parsed.data.needRequestId },
      select: {
        id: true,
        requesterId: true,
        title: true,
        status: true,
      },
    });

    if (!need) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "İhtiyaç ilanı bulunamadı.",
      };
    }

    if (need.requesterId === params.helperId) {
      return {
        ok: false,
        code: "FORBIDDEN",
        message: "Kendi ihtiyaç ilanınıza paylaşım teklifi gönderemezsiniz.",
      };
    }

    if (need.status === "FULFILLED" || need.status === "CLOSED") {
      return {
        ok: false,
        code: "INVALID_STATE",
        message: "Bu ihtiyaç ilanı artık aktif değil.",
      };
    }

    let verifiedItemId: string | null = null;
    let verifiedItemTitle: string | null = null;
    if (parsed.data.itemId) {
      const item = await prisma.item.findFirst({
        where: {
          id: parsed.data.itemId,
          ownerId: params.helperId,
          status: "AVAILABLE",
        },
        select: { id: true, title: true },
      });
      if (item) {
        verifiedItemId = item.id;
        verifiedItemTitle = item.title;
      }
    }

    const existing = await prisma.needOffer.findUnique({
      where: {
        needRequestId_helperId: {
          needRequestId: need.id,
          helperId: params.helperId,
        },
      },
      select: { id: true },
    });

    if (existing) {
      return {
        ok: false,
        code: "DUPLICATE_OFFER",
        message: "Bu ihtiyaç ilanı için zaten paylaşım teklifiniz iletildi.",
      };
    }

    const createdOffer = await prisma.needOffer.create({
      data: {
        needRequestId: need.id,
        helperId: params.helperId,
        itemId: verifiedItemId,
        message: safeMessage,
      },
    });

    const nextStatus: NeedRequestStatusValue =
      need.status === "OPEN" ? "MATCHED" : need.status;

    if (need.status === "OPEN") {
      await prisma.needRequest.update({
        where: { id: need.id },
        data: { status: "MATCHED" },
      });
    }

    await createNotification({
      userId: need.requesterId,
      type: "NEED_OFFER_RECEIVED",
      title: `${params.helperDisplayName} paylaşım teklifinde bulundu`,
      body: verifiedItemTitle
        ? `"${need.title}" ihtiyacın için "${verifiedItemTitle}" eşyasını paylaşabileceğini belirtti.`
        : `"${need.title}" ihtiyacın için: "${safeMessage}"`,
      href: verifiedItemId
        ? `/ilan/${verifiedItemId}`
        : `/ihtiyaclar#need-${need.id}`,
    });

    return {
      ok: true,
      offer: {
        id: createdOffer.id,
        needRequestId: createdOffer.needRequestId,
        helperId: createdOffer.helperId,
        helperDisplayName: params.helperDisplayName,
        helperTrustScore: params.helperTrustScore ?? 5.0,
        itemId: verifiedItemId,
        itemTitle: verifiedItemTitle,
        message: createdOffer.message,
        createdAtIso: createdOffer.createdAt.toISOString(),
      },
      updatedStatus: nextStatus,
    };
  }

  // Local dev store
  const state = getLocalDevState();
  const need = state.needRequests.get(parsed.data.needRequestId);
  if (!need) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "İhtiyaç ilanı bulunamadı.",
    };
  }

  if (need.requesterId === params.helperId) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Kendi ihtiyaç ilanınıza paylaşım teklifi gönderemezsiniz.",
    };
  }

  if (need.status === "FULFILLED" || need.status === "CLOSED") {
    return {
      ok: false,
      code: "INVALID_STATE",
      message: "Bu ihtiyaç ilanı artık aktif değil.",
    };
  }

  for (const offer of state.needOffers.values()) {
    if (
      offer.needRequestId === need.id &&
      offer.helperId === params.helperId
    ) {
      return {
        ok: false,
        code: "DUPLICATE_OFFER",
        message: "Bu ihtiyaç ilanı için zaten paylaşım teklifiniz iletildi.",
      };
    }
  }

  let verifiedItemId: string | null = null;
  let verifiedItemTitle: string | null = null;
  if (parsed.data.itemId) {
    const item = state.items.get(parsed.data.itemId);
    if (
      item &&
      item.ownerId === params.helperId &&
      item.status === "AVAILABLE"
    ) {
      verifiedItemId = item.id;
      verifiedItemTitle = item.title;
    }
  }

  const now = new Date();
  const record: LocalNeedOfferRecord = {
    id: randomUUID(),
    needRequestId: need.id,
    helperId: params.helperId,
    itemId: verifiedItemId,
    message: safeMessage,
    createdAt: now,
  };
  state.needOffers.set(record.id, record);

  if (need.status === "OPEN") {
    need.status = "MATCHED";
    need.updatedAt = now;
  }

  await createNotification({
    userId: need.requesterId,
    type: "NEED_OFFER_RECEIVED",
    title: `${params.helperDisplayName} paylaşım teklifinde bulundu`,
    body: verifiedItemTitle
      ? `"${need.title}" ihtiyacın için "${verifiedItemTitle}" eşyasını paylaşabileceğini belirtti.`
      : `"${need.title}" ihtiyacın için: "${safeMessage}"`,
    href: verifiedItemId
      ? `/ilan/${verifiedItemId}`
      : `/ihtiyaclar#need-${need.id}`,
  });

  return {
    ok: true,
    offer: {
      id: record.id,
      needRequestId: record.needRequestId,
      helperId: record.helperId,
      helperDisplayName: params.helperDisplayName,
      helperTrustScore: params.helperTrustScore ?? 5.0,
      itemId: verifiedItemId,
      itemTitle: verifiedItemTitle,
      message: record.message,
      createdAtIso: record.createdAt.toISOString(),
    },
    updatedStatus: need.status,
  };
}

/**
 * İhtiyaç ilanı sahibinin ilanı `FULFILLED` (Karşılandı) veya `CLOSED` (Kapatıldı)
 * olarak sonlandırmasını sağlar.
 */
export async function updateNeedRequestStatus(params: {
  actorUserId: string;
  input: UpdateNeedStatusInput;
}): Promise<
  { ok: true; needRequestId: string; status: NeedRequestStatusValue } | NeedMutationError
> {
  const parsed = updateNeedStatusSchema.safeParse(params.input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message:
        parsed.error.issues[0]?.message ?? "Durum güncelleme geçersiz.",
    };
  }

  if (isDatabaseConfigured()) {
    const need = await prisma.needRequest.findUnique({
      where: { id: parsed.data.needRequestId },
      select: { id: true, requesterId: true },
    });
    if (!need) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "İhtiyaç ilanı bulunamadı.",
      };
    }
    if (need.requesterId !== params.actorUserId) {
      return {
        ok: false,
        code: "FORBIDDEN",
        message: "Yalnızca kendi ihtiyaç ilanınızın durumunu güncelleyebilirsiniz.",
      };
    }

    await prisma.needRequest.update({
      where: { id: need.id },
      data: { status: parsed.data.status },
    });

    return {
      ok: true,
      needRequestId: need.id,
      status: parsed.data.status,
    };
  }

  const state = getLocalDevState();
  const need = state.needRequests.get(parsed.data.needRequestId);
  if (!need) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "İhtiyaç ilanı bulunamadı.",
    };
  }
  if (need.requesterId !== params.actorUserId) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Yalnızca kendi ihtiyaç ilanınızın durumunu güncelleyebilirsiniz.",
    };
  }

  need.status = parsed.data.status;
  need.updatedAt = new Date();

  return {
    ok: true,
    needRequestId: need.id,
    status: need.status,
  };
}
