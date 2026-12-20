import "server-only";
import { randomUUID } from "node:crypto";
import {
  generateItemEmbedding768,
  type GeminiLikeClient,
} from "@/lib/ai/gemini-item-service";
import { moderateItemContentWithGemini } from "@/lib/ai/gemini-moderation-service";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import { deleteOwnedItemImageFromStorage } from "@/lib/media/item-image-storage";
import { prisma } from "@/lib/prisma";
import { ensureUserProfileProvisioned } from "@/lib/profile/profile-service";
import { isOwnedItemStoragePath } from "@/lib/security/image-validator";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
  formatPublicNeighborhoodLabel,
  prepareNeighborhoodStoragePayload,
} from "@/lib/security/location-privacy";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import {
  sanitizePublicNeighborProfile,
  type PublicNeighborProfile,
} from "@/lib/trust/trust-badges";
import type {
  ItemCategoryValue,
  ItemConditionValue,
  ItemSharingTypeValue,
  ItemStatusValue,
} from "@/lib/validations/enums";
import type {
  PublishItemFormInput,
  UpdateItemFormInput,
} from "@/lib/validations/item-ai";

export interface PublicItemImageView {
  id: string;
  publicUrl: string;
  altText: string;
  mimeType: string;
  width: number | null;
  height: number | null;
}

/**
 * Herkese açık eşya ilanı görünümü:
 * Kesinlikle `approxLat`, `approxLng` veya sahip PII (`email`, `fullName`, `phoneHash`) içermez!
 */
export interface PublicItemDetailView {
  id: string;
  title: string;
  description: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  sharingType: ItemSharingTypeValue;
  status: ItemStatusValue;
  maxBorrowDays: number;
  depositNote: string | null;
  aiGeneratedTags: string[];
  aiConfidence: number | null;
  neighborhoodName: string | null;
  districtName: string | null;
  cityName: string | null;
  approxRadiusMeters: number;
  neighborhoodLabel: string;
  primaryImage: PublicItemImageView | null;
  images: PublicItemImageView[];
  owner: PublicNeighborProfile;
  isOwner: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OwnedItemEditDraft {
  itemId: string;
  title: string;
  description: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  sharingType: ItemSharingTypeValue;
  status: ItemStatusValue;
  maxBorrowDays: number;
  depositNote: string;
  tags: string[];
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  approxLat: number;
  approxLng: number;
  approxRadiusMeters: number;
  existingImage: {
    storagePath: string;
    publicUrl: string;
    altText: string;
    mimeType: "image/webp" | "image/jpeg" | "image/png" | "image/avif";
    sizeBytes: number;
    width: number | null;
    height: number | null;
  } | null;
}

export interface OwnerDefaultNeighborhoodContext {
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  approxLat: number;
  approxLng: number;
  approxRadiusMeters: number;
}

export type ItemServiceMutationResult =
  | {
      ok: true;
      itemId: string;
      status: ItemStatusValue;
      embeddingDimensions: 768;
      message: string;
    }
  | {
      ok: false;
      code:
        | "NOT_FOUND"
        | "FORBIDDEN"
        | "INVALID_STORAGE_OWNERSHIP"
        | "ACTIVE_BORROW_CONFLICT"
        | "LOCATION_PRIVACY_VIOLATION"
        | "MODERATION_REJECTED";
      message: string;
    };

export async function getOwnerDefaultNeighborhoodContext(
  sessionUser: AuthenticatedSessionUser,
): Promise<OwnerDefaultNeighborhoodContext> {
  await ensureUserProfileProvisioned(sessionUser);
  const fallbackBlurred = blurCoordinates(
    { lat: 40.9879, lng: 29.0268 },
    DEFAULT_PRIVACY_RADIUS_METERS,
  );

  if (isDatabaseConfigured()) {
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        cityName: true,
        districtName: true,
        neighborhoodName: true,
        approxLat: true,
        approxLng: true,
        approxRadiusMeters: true,
      },
    });

    if (user) {
      return {
        cityName: user.cityName ?? "İstanbul",
        districtName: user.districtName ?? "Kadıköy",
        neighborhoodName: user.neighborhoodName ?? "Caferağa",
        approxLat: user.approxLat ?? fallbackBlurred.approxLat,
        approxLng: user.approxLng ?? fallbackBlurred.approxLng,
        approxRadiusMeters:
          user.approxRadiusMeters ?? DEFAULT_PRIVACY_RADIUS_METERS,
      };
    }
  } else {
    const localUser = getLocalDevState().users.get(sessionUser.id);
    if (localUser) {
      return {
        cityName: localUser.cityName ?? "İstanbul",
        districtName: localUser.districtName ?? "Kadıköy",
        neighborhoodName: localUser.neighborhoodName ?? "Caferağa",
        approxLat: localUser.approxLat ?? fallbackBlurred.approxLat,
        approxLng: localUser.approxLng ?? fallbackBlurred.approxLng,
        approxRadiusMeters:
          localUser.approxRadiusMeters ?? DEFAULT_PRIVACY_RADIUS_METERS,
      };
    }
  }

  return {
    cityName: "İstanbul",
    districtName: "Kadıköy",
    neighborhoodName: "Caferağa",
    approxLat: fallbackBlurred.approxLat,
    approxLng: fallbackBlurred.approxLng,
    approxRadiusMeters: DEFAULT_PRIVACY_RADIUS_METERS,
  };
}

/**
 * Yeni eşya ilanını bulanıklaştırılmış ~500m mahalle konumu, doğrulanmış fotoğrafı
 * ve 768 boyutlu Gemini `pgvector` embedding vektörüyle birlikte kaydeder.
 */
export async function createSharedItem(
  params: {
    sessionUser: AuthenticatedSessionUser;
    input: PublishItemFormInput;
  },
  injectedAiClient?: GeminiLikeClient | null,
): Promise<ItemServiceMutationResult> {
  const { sessionUser, input } = params;
  await ensureUserProfileProvisioned(sessionUser);

  // IDOR & Storage Sahiplik Denetimi: görsel yalnızca bu kullanıcının klasörüne ait olabilir
  if (!isOwnedItemStoragePath(sessionUser.id, input.image.storagePath)) {
    return {
      ok: false,
      code: "INVALID_STORAGE_OWNERSHIP",
      message:
        "Yüklenen fotoğraf oturumunuzla eşleşmiyor. Lütfen fotoğrafı yeniden yükleyin.",
    };
  }

  let safeLocation;
  try {
    safeLocation = prepareNeighborhoodStoragePayload({
      cityName: input.cityName,
      districtName: input.districtName,
      neighborhoodName: input.neighborhoodName,
      rawCoordinates: {
        lat: input.location.lat,
        lng: input.location.lng,
      },
      radiusMeters: input.location.radiusMeters,
    });
  } catch (err) {
    return {
      ok: false,
      code: "LOCATION_PRIVACY_VIOLATION",
      message:
        err instanceof Error
          ? err.message
          : "Konum gizliliği kurallarına aykırı adres bilgisi tespit edildi.",
    };
  }

  // Faz 10: İlan başlığı, açıklaması ve etiketleri için AI yasaklı ürün/içerik kontrolü
  const moderation = await moderateItemContentWithGemini(
    {
      title: input.title,
      description: input.description,
      tags: input.tags,
    },
    injectedAiClient,
  );
  if (!moderation.allowed) {
    return {
      ok: false,
      code: "MODERATION_REJECTED",
      message: moderation.reasonTr,
    };
  }

  const embedding = await generateItemEmbedding768(
    {
      title: input.title,
      description: input.description,
      category: input.category,
      condition: input.condition,
      sharingType: input.sharingType,
      tags: input.tags,
    },
    injectedAiClient,
  );

  if (isDatabaseConfigured()) {
    const createdId = await prisma.$transaction(async (tx) => {
      const created = await tx.item.create({
        data: {
          ownerId: sessionUser.id,
          title: input.title.trim(),
          description: input.description.trim(),
          category: input.category,
          condition: input.condition,
          sharingType: input.sharingType,
          status: "AVAILABLE",
          maxBorrowDays: input.maxBorrowDays,
          depositNote: input.depositNote?.trim() || null,
          aiGeneratedTags: input.tags,
          aiConfidence: input.aiConfidence ?? null,
          neighborhoodName: safeLocation.neighborhoodName,
          approxLat: safeLocation.approxLat,
          approxLng: safeLocation.approxLng,
          approxRadiusMeters: safeLocation.approxRadiusMeters,
          images: {
            create: {
              storagePath: input.image.storagePath,
              publicUrl: input.image.publicUrl,
              altText: input.image.altText.trim(),
              mimeType: input.image.mimeType,
              sizeBytes: input.image.sizeBytes,
              width: input.image.width ?? null,
              height: input.image.height ?? null,
              sortOrder: 0,
              isPrimary: true,
            },
          },
        },
        select: { id: true },
      });

      await tx.$executeRaw`
        UPDATE "items"
        SET "embedding" = ${embedding.pgVectorLiteral}::vector
        WHERE "id" = ${created.id}::uuid
          AND "owner_id" = ${sessionUser.id}::uuid
      `;

      return created.id;
    });

    return {
      ok: true,
      itemId: createdId,
      status: "AVAILABLE",
      embeddingDimensions: embedding.dimensions,
      message:
        "Eşya ilanınız mahallenizde yayımlandı! Komşular artık ilanınızı keşfedebilir.",
    };
  }

  const state = getLocalDevState();
  const now = new Date();
  const itemId = randomUUID();

  state.items.set(itemId, {
    id: itemId,
    ownerId: sessionUser.id,
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    condition: input.condition,
    sharingType: input.sharingType,
    status: "AVAILABLE",
    maxBorrowDays: input.maxBorrowDays,
    depositNote: input.depositNote?.trim() || null,
    aiGeneratedTags: [...input.tags],
    aiConfidence: input.aiConfidence ?? null,
    neighborhoodName: safeLocation.neighborhoodName,
    districtName: safeLocation.districtName,
    cityName: safeLocation.cityName,
    approxLat: safeLocation.approxLat,
    approxLng: safeLocation.approxLng,
    approxRadiusMeters: safeLocation.approxRadiusMeters,
    embedding: embedding.values,
    primaryImage: {
      id: randomUUID(),
      storagePath: input.image.storagePath,
      publicUrl: input.image.publicUrl,
      altText: input.image.altText.trim(),
      mimeType: input.image.mimeType,
      sizeBytes: input.image.sizeBytes,
      width: input.image.width ?? null,
      height: input.image.height ?? null,
    },
    createdAt: now,
    updatedAt: now,
  });

  return {
    ok: true,
    itemId,
    status: "AVAILABLE",
    embeddingDimensions: embedding.dimensions,
    message:
      "Eşya ilanınız mahallenizde yayımlandı! Komşular artık ilanınızı keşfedebilir.",
  };
}

/**
 * Mevcut bir eşya ilanını yalnızca ilan sahibi (`ownerId === sessionUser.id`) düzenleyebilir.
 * Başlık, açıklama, kategori veya etiketler güncellendiğinde `pgvector` embedding yenilenir.
 */
export async function updateOwnedSharedItem(
  params: {
    sessionUser: AuthenticatedSessionUser;
    input: UpdateItemFormInput;
  },
  injectedAiClient?: GeminiLikeClient | null,
): Promise<ItemServiceMutationResult> {
  const { sessionUser, input } = params;

  if (
    input.image &&
    !isOwnedItemStoragePath(sessionUser.id, input.image.storagePath)
  ) {
    return {
      ok: false,
      code: "INVALID_STORAGE_OWNERSHIP",
      message:
        "Yüklenen yeni fotoğraf oturumunuzla eşleşmiyor. Lütfen fotoğrafı yeniden seçin.",
    };
  }

  let safeLocation;
  try {
    safeLocation = prepareNeighborhoodStoragePayload({
      cityName: input.cityName,
      districtName: input.districtName,
      neighborhoodName: input.neighborhoodName,
      rawCoordinates: {
        lat: input.location.lat,
        lng: input.location.lng,
      },
      radiusMeters: input.location.radiusMeters,
    });
  } catch (err) {
    return {
      ok: false,
      code: "LOCATION_PRIVACY_VIOLATION",
      message:
        err instanceof Error
          ? err.message
          : "Konum gizliliği kurallarına aykırı adres bilgisi tespit edildi.",
    };
  }

  // Faz 10: İlan başlığı, açıklaması ve etiketleri için AI yasaklı ürün/içerik kontrolü
  const moderation = await moderateItemContentWithGemini(
    {
      title: input.title,
      description: input.description,
      tags: input.tags,
    },
    injectedAiClient,
  );
  if (!moderation.allowed) {
    return {
      ok: false,
      code: "MODERATION_REJECTED",
      message: moderation.reasonTr,
    };
  }

  const embedding = await generateItemEmbedding768(
    {
      title: input.title,
      description: input.description,
      category: input.category,
      condition: input.condition,
      sharingType: input.sharingType,
      tags: input.tags,
    },
    injectedAiClient,
  );

  if (isDatabaseConfigured()) {
    const existing = await prisma.item.findUnique({
      where: { id: input.itemId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
          select: { id: true, storagePath: true },
        },
      },
    });

    if (!existing || existing.status === "ARCHIVED") {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Düzenlemek istediğiniz eşya ilanı bulunamadı.",
      };
    }

    if (existing.ownerId !== sessionUser.id) {
      return {
        ok: false,
        code: "FORBIDDEN",
        message:
          "Bu eşya ilanını düzenleme yetkiniz yok. Yalnızca kendi ilanlarınızı güncelleyebilirsiniz.",
      };
    }

    const oldPathsToCleanup: string[] = [];

    await prisma.$transaction(async (tx) => {
      await tx.item.update({
        where: { id: existing.id },
        data: {
          title: input.title.trim(),
          description: input.description.trim(),
          category: input.category,
          condition: input.condition,
          sharingType: input.sharingType,
          maxBorrowDays: input.maxBorrowDays,
          depositNote: input.depositNote?.trim() || null,
          aiGeneratedTags: input.tags,
          neighborhoodName: safeLocation.neighborhoodName,
          approxLat: safeLocation.approxLat,
          approxLng: safeLocation.approxLng,
          approxRadiusMeters: safeLocation.approxRadiusMeters,
        },
      });

      if (input.image) {
        const currentPrimary = existing.images[0];
        if (
          currentPrimary &&
          currentPrimary.storagePath !== input.image.storagePath
        ) {
          oldPathsToCleanup.push(currentPrimary.storagePath);
          await tx.itemImage.deleteMany({
            where: { itemId: existing.id },
          });
        }

        if (
          !currentPrimary ||
          currentPrimary.storagePath !== input.image.storagePath
        ) {
          await tx.itemImage.create({
            data: {
              itemId: existing.id,
              storagePath: input.image.storagePath,
              publicUrl: input.image.publicUrl,
              altText: input.image.altText.trim(),
              mimeType: input.image.mimeType,
              sizeBytes: input.image.sizeBytes,
              width: input.image.width ?? null,
              height: input.image.height ?? null,
              sortOrder: 0,
              isPrimary: true,
            },
          });
        } else {
          await tx.itemImage.update({
            where: { id: currentPrimary.id },
            data: { altText: input.image.altText.trim() },
          });
        }
      }

      await tx.$executeRaw`
        UPDATE "items"
        SET "embedding" = ${embedding.pgVectorLiteral}::vector
        WHERE "id" = ${existing.id}::uuid
          AND "owner_id" = ${sessionUser.id}::uuid
      `;
    });

    for (const oldPath of oldPathsToCleanup) {
      await deleteOwnedItemImageFromStorage({
        ownerId: sessionUser.id,
        storagePath: oldPath,
      });
    }

    return {
      ok: true,
      itemId: existing.id,
      status: existing.status,
      embeddingDimensions: embedding.dimensions,
      message: "Eşya ilanınız başarıyla güncellendi.",
    };
  }

  const state = getLocalDevState();
  const localItem = state.items.get(input.itemId);
  if (!localItem || localItem.status === "ARCHIVED") {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Düzenlemek istediğiniz eşya ilanı bulunamadı.",
    };
  }

  if (localItem.ownerId !== sessionUser.id) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message:
        "Bu eşya ilanını düzenleme yetkiniz yok. Yalnızca kendi ilanlarınızı güncelleyebilirsiniz.",
    };
  }

  localItem.title = input.title.trim();
  localItem.description = input.description.trim();
  localItem.category = input.category;
  localItem.condition = input.condition;
  localItem.sharingType = input.sharingType;
  localItem.maxBorrowDays = input.maxBorrowDays;
  localItem.depositNote = input.depositNote?.trim() || null;
  localItem.aiGeneratedTags = [...input.tags];
  localItem.neighborhoodName = safeLocation.neighborhoodName;
  localItem.districtName = safeLocation.districtName;
  localItem.cityName = safeLocation.cityName;
  localItem.approxLat = safeLocation.approxLat;
  localItem.approxLng = safeLocation.approxLng;
  localItem.approxRadiusMeters = safeLocation.approxRadiusMeters;
  localItem.embedding = embedding.values;
  localItem.updatedAt = new Date();

  if (input.image) {
    localItem.primaryImage = {
      id: localItem.primaryImage?.id ?? randomUUID(),
      storagePath: input.image.storagePath,
      publicUrl: input.image.publicUrl,
      altText: input.image.altText.trim(),
      mimeType: input.image.mimeType,
      sizeBytes: input.image.sizeBytes,
      width: input.image.width ?? null,
      height: input.image.height ?? null,
    };
  }

  return {
    ok: true,
    itemId: localItem.id,
    status: localItem.status,
    embeddingDimensions: embedding.dimensions,
    message: "Eşya ilanınız başarıyla güncellendi.",
  };
}

/**
 * Eşya ilanını geçici olarak "Paylaşıma Kapalı" (`PAUSED`) yapar veya tekrar "Müsait" (`AVAILABLE`) durumuna açar.
 */
export async function setOwnedItemAvailabilityStatus(params: {
  sessionUser: AuthenticatedSessionUser;
  itemId: string;
  nextStatus: "AVAILABLE" | "PAUSED";
}): Promise<ItemServiceMutationResult> {
  const { sessionUser, itemId, nextStatus } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.item.findUnique({
      where: { id: itemId },
      select: { id: true, ownerId: true, status: true },
    });

    if (!existing || existing.status === "ARCHIVED") {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "İlgili eşya ilanı bulunamadı.",
      };
    }

    if (existing.ownerId !== sessionUser.id) {
      return {
        ok: false,
        code: "FORBIDDEN",
        message:
          "Yalnızca kendi eşya ilanlarınızın paylaşım durumunu değiştirebilirsiniz.",
      };
    }

    if (existing.status === "BORROWED" || existing.status === "RESERVED") {
      return {
        ok: false,
        code: "ACTIVE_BORROW_CONFLICT",
        message:
          "Şu anda bir komşuda ödünçte veya rezerve olan eşyanın durumu iade tamamlanana kadar değiştirilemez.",
      };
    }

    await prisma.item.update({
      where: { id: existing.id },
      data: { status: nextStatus },
    });

    return {
      ok: true,
      itemId: existing.id,
      status: nextStatus,
      embeddingDimensions: 768,
      message:
        nextStatus === "PAUSED"
          ? "İlan geçici olarak paylaşıma kapatıldı. Dilediğiniz an tekrar açabilirsiniz."
          : "İlan tekrar komşuların paylaşımına açıldı!",
    };
  }

  const localItem = getLocalDevState().items.get(itemId);
  if (!localItem || localItem.status === "ARCHIVED") {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "İlgili eşya ilanı bulunamadı.",
    };
  }

  if (localItem.ownerId !== sessionUser.id) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message:
        "Yalnızca kendi eşya ilanlarınızın paylaşım durumunu değiştirebilirsiniz.",
    };
  }

  if (localItem.status === "BORROWED" || localItem.status === "RESERVED") {
    return {
      ok: false,
      code: "ACTIVE_BORROW_CONFLICT",
      message:
        "Şu anda bir komşuda ödünçte veya rezerve olan eşyanın durumu iade tamamlanana kadar değiştirilemez.",
    };
  }

  localItem.status = nextStatus;
  localItem.updatedAt = new Date();

  return {
    ok: true,
    itemId: localItem.id,
    status: nextStatus,
    embeddingDimensions: 768,
    message:
      nextStatus === "PAUSED"
        ? "İlan geçici olarak paylaşıma kapatıldı. Dilediğiniz an tekrar açabilirsiniz."
        : "İlan tekrar komşuların paylaşımına açıldı!",
  };
}

/**
 * Eşya ilanını ve ilişkili Storage görsellerini güvenli şekilde siler / arşivler.
 * Aktif ödünç veya rezervasyon varsa veri bütünlüğü için silmeyi engeller.
 */
export async function deleteOwnedSharedItem(params: {
  sessionUser: AuthenticatedSessionUser;
  itemId: string;
}): Promise<ItemServiceMutationResult> {
  const { sessionUser, itemId } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.item.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        images: { select: { storagePath: true } },
        _count: { select: { borrowRequests: true } },
      },
    });

    if (!existing || existing.status === "ARCHIVED") {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Silmek istediğiniz eşya ilanı bulunamadı.",
      };
    }

    if (existing.ownerId !== sessionUser.id) {
      return {
        ok: false,
        code: "FORBIDDEN",
        message: "Yalnızca kendi eşya ilanlarınızı silebilirsiniz.",
      };
    }

    if (existing.status === "BORROWED" || existing.status === "RESERVED") {
      return {
        ok: false,
        code: "ACTIVE_BORROW_CONFLICT",
        message:
          "Şu anda ödünçte veya rezerve durumda olan bir eşya ilanı iade tamamlanmadan silinemez.",
      };
    }

    // Geçmiş tamamlanmış paylaşım/değerlendirme kaydı varsa geçmişi korumak için ARCHIVED yap ve görselleri sil; yoksa satırı tamamen sil
    if (existing._count.borrowRequests > 0) {
      await prisma.$transaction([
        prisma.itemImage.deleteMany({ where: { itemId: existing.id } }),
        prisma.item.update({
          where: { id: existing.id },
          data: { status: "ARCHIVED" },
        }),
      ]);
    } else {
      await prisma.item.delete({
        where: { id: existing.id },
      });
    }

    for (const img of existing.images) {
      await deleteOwnedItemImageFromStorage({
        ownerId: sessionUser.id,
        storagePath: img.storagePath,
      });
    }

    return {
      ok: true,
      itemId: existing.id,
      status: "ARCHIVED",
      embeddingDimensions: 768,
      message: "Eşya ilanınız kalıcı olarak kaldırıldı.",
    };
  }

  const state = getLocalDevState();
  const localItem = state.items.get(itemId);
  if (!localItem || localItem.status === "ARCHIVED") {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Silmek istediğiniz eşya ilanı bulunamadı.",
    };
  }

  if (localItem.ownerId !== sessionUser.id) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Yalnızca kendi eşya ilanlarınızı silebilirsiniz.",
    };
  }

  if (localItem.status === "BORROWED" || localItem.status === "RESERVED") {
    return {
      ok: false,
      code: "ACTIVE_BORROW_CONFLICT",
      message:
        "Şu anda ödünçte veya rezerve durumda olan bir eşya ilanı iade tamamlanmadan silinemez.",
    };
  }

  if (localItem.primaryImage) {
    await deleteOwnedItemImageFromStorage({
      ownerId: sessionUser.id,
      storagePath: localItem.primaryImage.storagePath,
    });
  }

  state.items.delete(itemId);

  return {
    ok: true,
    itemId,
    status: "ARCHIVED",
    embeddingDimensions: 768,
    message: "Eşya ilanınız kalıcı olarak kaldırıldı.",
  };
}

/**
 * Herkese açık eşya detay verisini PII ve koordinat sızdırmadan döndürür.
 * `PAUSED` ilanları yalnızca ilan sahibinin kendisi görüntüleyebilir; `ARCHIVED` ilanlar hiçbir zaman gösterilmez.
 */
export async function getPublicItemDetailById(
  itemId: string,
  viewerUserId?: string | null,
): Promise<PublicItemDetailView | null> {
  if (isDatabaseConfigured()) {
    const item = await prisma.item.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        ownerId: true,
        title: true,
        description: true,
        category: true,
        condition: true,
        sharingType: true,
        status: true,
        maxBorrowDays: true,
        depositNote: true,
        aiGeneratedTags: true,
        aiConfidence: true,
        neighborhoodName: true,
        approxRadiusMeters: true,
        createdAt: true,
        updatedAt: true,
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
          take: 8,
          select: {
            id: true,
            publicUrl: true,
            altText: true,
            mimeType: true,
            width: true,
            height: true,
          },
        },
        owner: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            bio: true,
            verificationLevel: true,
            trustScore: true,
            completedSharesCount: true,
            avgResponseMinutes: true,
            neighborhoodName: true,
            districtName: true,
            cityName: true,
            approxRadiusMeters: true,
            createdAt: true,
          },
        },
      },
    });

    if (!item || item.status === "ARCHIVED") {
      return null;
    }

    const isOwner = Boolean(viewerUserId && viewerUserId === item.ownerId);
    if (item.status === "PAUSED" && !isOwner) {
      return null;
    }

    const districtName = item.owner.districtName ?? null;
    const cityName = item.owner.cityName ?? null;
    const neighborhoodName =
      item.neighborhoodName ?? item.owner.neighborhoodName ?? null;

    return {
      id: item.id,
      title: item.title,
      description: item.description,
      category: item.category,
      condition: item.condition,
      sharingType: item.sharingType,
      status: item.status,
      maxBorrowDays: item.maxBorrowDays,
      depositNote: item.depositNote,
      aiGeneratedTags: item.aiGeneratedTags,
      aiConfidence: item.aiConfidence,
      neighborhoodName,
      districtName,
      cityName,
      approxRadiusMeters: item.approxRadiusMeters,
      neighborhoodLabel: formatPublicNeighborhoodLabel({
        neighborhoodName,
        districtName,
        cityName,
        approxRadiusMeters: item.approxRadiusMeters,
      }),
      primaryImage: item.images[0] ?? null,
      images: item.images,
      owner: sanitizePublicNeighborProfile(item.owner),
      isOwner,
      createdAtIso: item.createdAt.toISOString(),
      updatedAtIso: item.updatedAt.toISOString(),
    };
  }

  const state = getLocalDevState();
  const localItem = state.items.get(itemId);
  if (!localItem || localItem.status === "ARCHIVED") {
    return null;
  }

  const isOwner = Boolean(viewerUserId && viewerUserId === localItem.ownerId);
  if (localItem.status === "PAUSED" && !isOwner) {
    return null;
  }

  const ownerRecord = state.users.get(localItem.ownerId);
  if (!ownerRecord) {
    return null;
  }

  const neighborhoodName =
    localItem.neighborhoodName ?? ownerRecord.neighborhoodName ?? null;
  const districtName =
    localItem.districtName ?? ownerRecord.districtName ?? null;
  const cityName = localItem.cityName ?? ownerRecord.cityName ?? null;
  const approxRadiusMeters =
    localItem.approxRadiusMeters ??
    ownerRecord.approxRadiusMeters ??
    DEFAULT_PRIVACY_RADIUS_METERS;

  return {
    id: localItem.id,
    title: localItem.title,
    description: localItem.description,
    category: localItem.category,
    condition: localItem.condition,
    sharingType: localItem.sharingType,
    status: localItem.status,
    maxBorrowDays: localItem.maxBorrowDays,
    depositNote: localItem.depositNote ?? null,
    aiGeneratedTags: localItem.aiGeneratedTags ?? [],
    aiConfidence: localItem.aiConfidence ?? null,
    neighborhoodName,
    districtName,
    cityName,
    approxRadiusMeters,
    neighborhoodLabel: formatPublicNeighborhoodLabel({
      neighborhoodName,
      districtName,
      cityName,
      approxRadiusMeters,
    }),
    primaryImage: localItem.primaryImage
      ? {
          id: localItem.primaryImage.id,
          publicUrl: localItem.primaryImage.publicUrl,
          altText: localItem.primaryImage.altText,
          mimeType: localItem.primaryImage.mimeType,
          width: localItem.primaryImage.width,
          height: localItem.primaryImage.height,
        }
      : null,
    images: localItem.primaryImage
      ? [
          {
            id: localItem.primaryImage.id,
            publicUrl: localItem.primaryImage.publicUrl,
            altText: localItem.primaryImage.altText,
            mimeType: localItem.primaryImage.mimeType,
            width: localItem.primaryImage.width,
            height: localItem.primaryImage.height,
          },
        ]
      : [],
    owner: sanitizePublicNeighborProfile(ownerRecord),
    isOwner,
    createdAtIso: localItem.createdAt.toISOString(),
    updatedAtIso: (localItem.updatedAt ?? localItem.createdAt).toISOString(),
  };
}

/**
 * Yalnızca ilan sahibinin kendi eşyasını düzenleme formuna doldurmak için kullanılır.
 * İlan başkasına aitse `FORBIDDEN`, mevcut değilse `NOT_FOUND` döndürür.
 */
export async function getOwnedItemEditDraft(
  sessionUser: AuthenticatedSessionUser,
  itemId: string,
): Promise<
  | { ok: true; draft: OwnedItemEditDraft }
  | { ok: false; reason: "NOT_FOUND" | "FORBIDDEN" }
> {
  const defaultLoc = await getOwnerDefaultNeighborhoodContext(sessionUser);

  if (isDatabaseConfigured()) {
    const item = await prisma.item.findUnique({
      where: { id: itemId },
      select: {
        id: true,
        ownerId: true,
        title: true,
        description: true,
        category: true,
        condition: true,
        sharingType: true,
        status: true,
        maxBorrowDays: true,
        depositNote: true,
        aiGeneratedTags: true,
        neighborhoodName: true,
        approxLat: true,
        approxLng: true,
        approxRadiusMeters: true,
        images: {
          orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
          take: 1,
          select: {
            storagePath: true,
            publicUrl: true,
            altText: true,
            mimeType: true,
            sizeBytes: true,
            width: true,
            height: true,
          },
        },
      },
    });

    if (!item || item.status === "ARCHIVED") {
      return { ok: false, reason: "NOT_FOUND" };
    }
    if (item.ownerId !== sessionUser.id) {
      return { ok: false, reason: "FORBIDDEN" };
    }

    const img = item.images[0];
    return {
      ok: true,
      draft: {
        itemId: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
        condition: item.condition,
        sharingType: item.sharingType,
        status: item.status,
        maxBorrowDays: item.maxBorrowDays,
        depositNote: item.depositNote ?? "",
        tags: item.aiGeneratedTags,
        cityName: defaultLoc.cityName,
        districtName: defaultLoc.districtName,
        neighborhoodName: item.neighborhoodName ?? defaultLoc.neighborhoodName,
        approxLat: item.approxLat,
        approxLng: item.approxLng,
        approxRadiusMeters: item.approxRadiusMeters,
        existingImage: img
          ? {
              storagePath: img.storagePath,
              publicUrl: img.publicUrl,
              altText: img.altText,
              mimeType: img.mimeType as
                | "image/webp"
                | "image/jpeg"
                | "image/png"
                | "image/avif",
              sizeBytes: img.sizeBytes,
              width: img.width,
              height: img.height,
            }
          : null,
      },
    };
  }

  const localItem = getLocalDevState().items.get(itemId);
  if (!localItem || localItem.status === "ARCHIVED") {
    return { ok: false, reason: "NOT_FOUND" };
  }
  if (localItem.ownerId !== sessionUser.id) {
    return { ok: false, reason: "FORBIDDEN" };
  }

  return {
    ok: true,
    draft: {
      itemId: localItem.id,
      title: localItem.title,
      description: localItem.description,
      category: localItem.category,
      condition: localItem.condition,
      sharingType: localItem.sharingType,
      status: localItem.status,
      maxBorrowDays: localItem.maxBorrowDays,
      depositNote: localItem.depositNote ?? "",
      tags: localItem.aiGeneratedTags ?? [],
      cityName: localItem.cityName ?? defaultLoc.cityName,
      districtName: localItem.districtName ?? defaultLoc.districtName,
      neighborhoodName:
        localItem.neighborhoodName ?? defaultLoc.neighborhoodName,
      approxLat: localItem.approxLat ?? defaultLoc.approxLat,
      approxLng: localItem.approxLng ?? defaultLoc.approxLng,
      approxRadiusMeters:
        localItem.approxRadiusMeters ?? defaultLoc.approxRadiusMeters,
      existingImage: localItem.primaryImage
        ? {
            storagePath: localItem.primaryImage.storagePath,
            publicUrl: localItem.primaryImage.publicUrl,
            altText: localItem.primaryImage.altText,
            mimeType: localItem.primaryImage.mimeType,
            sizeBytes: localItem.primaryImage.sizeBytes,
            width: localItem.primaryImage.width,
            height: localItem.primaryImage.height,
          }
        : null,
    },
  };
}
