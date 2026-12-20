import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
} from "@/lib/validations/enums";

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface ServerVerifiedImageResult {
  ok: true;
  detectedMimeType: AllowedImageMimeType;
  normalizedExtension: ".webp" | ".jpg" | ".png" | ".avif";
  sizeBytes: number;
  width: number | null;
  height: number | null;
}

export interface ServerImageValidationFailure {
  ok: false;
  code:
    | "EMPTY_FILE"
    | "FILE_TOO_LARGE"
    | "UNSUPPORTED_EXTENSION"
    | "UNSUPPORTED_MIME"
    | "MAGIC_BYTES_MISMATCH";
  message: string;
}

export type ServerImageValidationOutcome =
  | ServerVerifiedImageResult
  | ServerImageValidationFailure;

const EXTENSION_TO_MIME: Record<string, AllowedImageMimeType> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
};

const MIME_TO_CANONICAL_EXT: Record<
  AllowedImageMimeType,
  ".webp" | ".jpg" | ".png" | ".avif"
> = {
  "image/webp": ".webp",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/avif": ".avif",
};

/**
 * Dosyanın ham binary başlığını (magic bytes) inceleyerek gerçek görsel formatını tespit eder.
 * Sahte uzantılı (.webp olarak yeniden adlandırılmış .html, .svg, .exe vb.) dosyaları engeller.
 */
export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array,
): AllowedImageMimeType | null {
  if (bytes.byteLength < 12) {
    return null;
  }

  // WebP: "RIFF" (0..3) + [4 byte size] + "WEBP" (8..11)
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // AVIF (ISO Base Media File Format): bytes[4..7] === "ftyp" ve brand "avif" / "avis" / "mif1"
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(
      bytes[8] ?? 0,
      bytes[9] ?? 0,
      bytes[10] ?? 0,
      bytes[11] ?? 0,
    );
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return "image/avif";
    }
  }

  return null;
}

/**
 * PNG ve WebP (VP8X/VP8/VP8L) başlıklarından görsel boyutlarını (width/height) güvenli şekilde okur.
 */
export function extractImageDimensionsFromBytes(
  bytes: Uint8Array,
  mimeType: AllowedImageMimeType,
): { width: number | null; height: number | null } {
  if (mimeType === "image/png" && bytes.byteLength >= 24) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width > 0 && width <= 16384 && height > 0 && height <= 16384) {
      return { width, height };
    }
  }

  if (mimeType === "image/webp" && bytes.byteLength >= 30) {
    const chunkTag = String.fromCharCode(
      bytes[12] ?? 0,
      bytes[13] ?? 0,
      bytes[14] ?? 0,
      bytes[15] ?? 0,
    );

    if (chunkTag === "VP8X") {
      const width =
        1 +
        ((bytes[24] ?? 0) | ((bytes[25] ?? 0) << 8) | ((bytes[26] ?? 0) << 16));
      const height =
        1 +
        ((bytes[27] ?? 0) | ((bytes[28] ?? 0) << 8) | ((bytes[29] ?? 0) << 16));
      if (width > 0 && width <= 16384 && height > 0 && height <= 16384) {
        return { width, height };
      }
    } else if (
      chunkTag === "VP8L" &&
      bytes.byteLength >= 25 &&
      bytes[20] === 0x2f
    ) {
      const b0 = bytes[21] ?? 0;
      const b1 = bytes[22] ?? 0;
      const b2 = bytes[23] ?? 0;
      const b3 = bytes[24] ?? 0;
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      if (width > 0 && width <= 16384 && height > 0 && height <= 16384) {
        return { width, height };
      }
    }
  }

  return { width: null, height: null };
}

/**
 * Sunucu tarafında dosya boyutu, uzantı, beyan edilen MIME türü ve binary magic-byte imza uyumunu doğrular.
 */
export function verifyUploadedImageBuffer(params: {
  fileName: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  maxSizeBytes?: number;
}): ServerImageValidationOutcome {
  const maxBytes = params.maxSizeBytes ?? MAX_IMAGE_SIZE_BYTES;
  const sizeBytes = params.bytes.byteLength;

  if (sizeBytes <= 0) {
    return {
      ok: false,
      code: "EMPTY_FILE",
      message: "Yüklenen görsel dosyası boş olamaz.",
    };
  }

  if (sizeBytes > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      ok: false,
      code: "FILE_TOO_LARGE",
      message: `Görsel boyutu en fazla ${maxMb} MB olabilir. Lütfen fotoğrafı sıkıştırarak tekrar deneyin.`,
    };
  }

  const lowerName = params.fileName.trim().toLowerCase();
  const matchedExtension = ALLOWED_IMAGE_EXTENSIONS.find((ext) =>
    lowerName.endsWith(ext),
  );

  if (!matchedExtension) {
    return {
      ok: false,
      code: "UNSUPPORTED_EXTENSION",
      message:
        "Dosya uzantısı desteklenmiyor. Yalnızca .webp, .jpg, .jpeg, .png veya .avif yükleyebilirsiniz.",
    };
  }

  const normalizedMime = params.declaredMimeType.trim().toLowerCase();
  if (
    !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedMime)
  ) {
    return {
      ok: false,
      code: "UNSUPPORTED_MIME",
      message:
        "Geçersiz görsel MIME tipi. Yalnızca WebP, JPEG, PNG veya AVIF desteklenmektedir.",
    };
  }

  const detectedMime = detectImageMimeFromMagicBytes(params.bytes);
  if (!detectedMime) {
    return {
      ok: false,
      code: "MAGIC_BYTES_MISMATCH",
      message:
        "Dosya içeriği geçerli bir görsel imzası taşımıyor. Güvenlik nedeniyle yükleme reddedildi.",
    };
  }

  const expectedExtMime = EXTENSION_TO_MIME[matchedExtension];
  if (detectedMime !== normalizedMime || detectedMime !== expectedExtMime) {
    return {
      ok: false,
      code: "MAGIC_BYTES_MISMATCH",
      message:
        "Dosya içeriği ile beyan edilen görsel formatı uyuşmuyor. Lütfen orijinal bir fotoğraf seçin.",
    };
  }

  const { width, height } = extractImageDimensionsFromBytes(
    params.bytes,
    detectedMime,
  );

  return {
    ok: true,
    detectedMimeType: detectedMime,
    normalizedExtension: MIME_TO_CANONICAL_EXT[detectedMime],
    sizeBytes,
    width,
    height,
  };
}

const STORAGE_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9._-]+\.(webp|jpg|jpeg|png|avif)$/i;

/**
 * Supabase Storage yolunun path traversal içermediğini ve oturum sahibinin klasörüne ait olduğunu doğrular.
 */
export function buildSafeItemImageStoragePath(params: {
  ownerId: string;
  imageId: string;
  extension: ".webp" | ".jpg" | ".png" | ".avif";
}): string {
  const cleanOwner = params.ownerId.trim().toLowerCase();
  const cleanId = params.imageId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "");
  const candidate = `${cleanOwner}/${cleanId}${params.extension}`;

  if (
    candidate.includes("..") ||
    candidate.includes("\\") ||
    !STORAGE_PATH_REGEX.test(candidate)
  ) {
    throw new Error("Güvenli olmayan görsel depolama yolu üretildi.");
  }

  return candidate;
}

export function isOwnedItemStoragePath(
  ownerId: string,
  storagePath: string,
): boolean {
  const trimmed = storagePath.trim();
  if (
    trimmed.length < 8 ||
    trimmed.length > 512 ||
    trimmed.includes("..") ||
    trimmed.includes("\\") ||
    !STORAGE_PATH_REGEX.test(trimmed)
  ) {
    return false;
  }

  const folderOwner = trimmed.split("/")[0]?.toLowerCase();
  return folderOwner === ownerId.trim().toLowerCase();
}
