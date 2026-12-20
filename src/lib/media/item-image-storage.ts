import "server-only";
import { randomUUID } from "node:crypto";
import {
  buildSafeItemImageStoragePath,
  isOwnedItemStoragePath,
  verifyUploadedImageBuffer,
} from "@/lib/security/image-validator";
import {
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import { itemImageUploadSchema, validateWithZod } from "@/lib/validations";

export const ITEM_IMAGES_BUCKET = "item-images";

export interface StoredItemImageDescriptor {
  id: string;
  storagePath: string;
  publicUrl: string;
  altText: string;
  mimeType: "image/webp" | "image/jpeg" | "image/png" | "image/avif";
  sizeBytes: number;
  width: number | null;
  height: number | null;
  storageBackend: "supabase" | "local-inline";
}

export type UploadItemImageOutcome =
  | {
      ok: true;
      image: StoredItemImageDescriptor;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

/**
 * Sunucu tarafında Zod + magic-byte doğrulamasını çalıştırır ve görseli
 * Supabase Storage (`item-images/<ownerId>/<uuid>.webp`) bucket'ına yükler.
 * Yerel geliştirme/test modunda (Supabase yapılandırılmadığında) aynı güvenlik
 * kontrollerinden geçirerek inline WebP veri URL'si üretir.
 */
export async function validateAndStoreItemImage(params: {
  ownerId: string;
  fileName: string;
  declaredMimeType: string;
  altText: string;
  bytes: Uint8Array;
}): Promise<UploadItemImageOutcome> {
  // 1. Sunucu tarafı Zod şema doğrulaması (isim, uzantı, MIME, boyut, altText)
  const metaCheck = validateWithZod(itemImageUploadSchema, {
    fileName: params.fileName,
    mimeType: params.declaredMimeType,
    sizeBytes: params.bytes.byteLength,
    altText: params.altText,
  });

  if (!metaCheck.ok) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_IMAGE_METADATA",
      message: metaCheck.message,
    };
  }

  // 2. Binary Magic-Bytes & gerçek MIME doğrulaması (sahte uzantı koruması)
  const binaryCheck = verifyUploadedImageBuffer({
    fileName: metaCheck.data.fileName,
    declaredMimeType: metaCheck.data.mimeType,
    bytes: params.bytes,
  });

  if (!binaryCheck.ok) {
    return {
      ok: false,
      status: 415,
      code: binaryCheck.code,
      message: binaryCheck.message,
    };
  }

  const imageId = randomUUID();
  const storagePath = buildSafeItemImageStoragePath({
    ownerId: params.ownerId,
    imageId,
    extension: binaryCheck.normalizedExtension,
  });

  if (!isOwnedItemStoragePath(params.ownerId, storagePath)) {
    return {
      ok: false,
      status: 403,
      code: "INVALID_STORAGE_PATH",
      message: "Görsel depolama yolu güvenlik denetiminden geçemedi.",
    };
  }

  // 3. Supabase Storage mevcutsa "item-images" bucket'ına yükle
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return {
        ok: false,
        status: 500,
        code: "STORAGE_CLIENT_UNAVAILABLE",
        message: "Görsel depolama bağlantısı başlatılamadı.",
      };
    }

    const { error: uploadError } = await supabase.storage
      .from(ITEM_IMAGES_BUCKET)
      .upload(storagePath, params.bytes, {
        contentType: binaryCheck.detectedMimeType,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadError) {
      return {
        ok: false,
        status: 502,
        code: "STORAGE_UPLOAD_FAILED",
        message:
          "Fotoğraf depolama alanına yüklenirken bir sorun oluştu. Lütfen tekrar deneyin.",
      };
    }

    const {
      data: { publicUrl },
    } = supabase.storage.from(ITEM_IMAGES_BUCKET).getPublicUrl(storagePath);

    return {
      ok: true,
      image: {
        id: imageId,
        storagePath,
        publicUrl,
        altText: metaCheck.data.altText,
        mimeType: binaryCheck.detectedMimeType,
        sizeBytes: binaryCheck.sizeBytes,
        width: binaryCheck.width,
        height: binaryCheck.height,
        storageBackend: "supabase",
      },
    };
  }

  // 4. Yerel geliştirme yedek katmanı: doğrulanmış binary'den güvenli data URL üret
  const base64 = Buffer.from(params.bytes).toString("base64");
  const inlineDataUrl = `data:${binaryCheck.detectedMimeType};base64,${base64}`;

  return {
    ok: true,
    image: {
      id: imageId,
      storagePath,
      publicUrl: inlineDataUrl,
      altText: metaCheck.data.altText,
      mimeType: binaryCheck.detectedMimeType,
      sizeBytes: binaryCheck.sizeBytes,
      width: binaryCheck.width,
      height: binaryCheck.height,
      storageBackend: "local-inline",
    },
  };
}

/**
 * Eşya silindiğinde veya görsel değiştirildiğinde Supabase Storage üzerindeki dosyayı temizler.
 * Yalnızca ilan sahibinin kendi klasöründeki (`isOwnedItemStoragePath`) yollara izin verir.
 */
export async function deleteOwnedItemImageFromStorage(params: {
  ownerId: string;
  storagePath: string;
}): Promise<boolean> {
  if (!isOwnedItemStoragePath(params.ownerId, params.storagePath)) {
    return false;
  }

  if (!isSupabaseConfigured()) {
    return true;
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return false;
  }

  const { error } = await supabase.storage
    .from(ITEM_IMAGES_BUCKET)
    .remove([params.storagePath]);

  return !error;
}
