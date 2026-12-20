import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
} from "@/lib/validations/enums";

export const DEFAULT_WEBP_MAX_DIMENSION = 1600;
export const DEFAULT_WEBP_QUALITY = 0.82;
export const FALLBACK_WEBP_QUALITY = 0.68;
export const TARGET_OPTIMIZED_IMAGE_BYTES = 1_500 * 1024; // ~1.5 MB hedef WebP tavanı
export const MAX_RAW_CLIENT_INPUT_BYTES = 15 * 1024 * 1024; // Sıkıştırma öncesi ham fotoğraf tavanı (15 MB)

export interface TargetImageDimensions {
  width: number;
  height: number;
  wasResized: boolean;
}

export interface CompressedWebpImageResult {
  file: File;
  blob: Blob;
  previewDataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  mimeType: "image/webp";
}

export interface ClientImagePrecheckFailure {
  ok: false;
  message: string;
}

export interface ClientImagePrecheckSuccess {
  ok: true;
}

/**
 * En-boy oranını bozmadan uzun kenarı maxDimension (varsayılan 1600px) sınırına ölçekler.
 * Yalnızca küçültme (downscale) yapar; küçük görselleri büyütüp bulanıklaştırmaz.
 */
export function computeTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxDimension = DEFAULT_WEBP_MAX_DIMENSION,
): TargetImageDimensions {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth <= 0 ||
    sourceHeight <= 0
  ) {
    throw new RangeError("Görsel boyutları pozitif sayı olmalıdır.");
  }

  const safeMax = Math.max(256, Math.round(maxDimension));
  const longestSide = Math.max(sourceWidth, sourceHeight);

  if (longestSide <= safeMax) {
    return {
      width: Math.round(sourceWidth),
      height: Math.round(sourceHeight),
      wasResized: false,
    };
  }

  const scale = safeMax / longestSide;
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
    wasResized: true,
  };
}

export function calculateCompressionSavings(
  originalBytes: number,
  compressedBytes: number,
): number {
  if (originalBytes <= 0 || compressedBytes >= originalBytes) {
    return 0;
  }
  return Math.min(
    99,
    Math.max(
      0,
      Math.round(((originalBytes - compressedBytes) / originalBytes) * 100),
    ),
  );
}

export function formatBytesTr(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeWebpFileName(originalName: string): string {
  const base = originalName
    .trim()
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const safeStem = (base || "komsu-esya").slice(0, 64);
  return `${safeStem}.webp`;
}

/**
 * Sıkıştırma öncesi istemcide seçilen ham dosyayı doğrular.
 */
export function validateClientSelectedImageFile(file: {
  name: string;
  type: string;
  size: number;
}): ClientImagePrecheckSuccess | ClientImagePrecheckFailure {
  if (file.size <= 0) {
    return {
      ok: false,
      message: "Seçilen fotoğraf dosyası boş görünüyor.",
    };
  }

  if (file.size > MAX_RAW_CLIENT_INPUT_BYTES) {
    return {
      ok: false,
      message:
        "Fotoğraf boyutu çok yüksek (15 MB üzeri). Lütfen daha küçük bir fotoğraf seçin.",
    };
  }

  const normalizedMime = file.type.trim().toLowerCase();
  if (
    !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(normalizedMime)
  ) {
    return {
      ok: false,
      message:
        "Yalnızca JPEG, PNG, WebP veya AVIF formatında eşya fotoğrafı seçebilirsiniz.",
    };
  }

  return { ok: true };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Görsel önizleme verisi okunamadı."));
      }
    };
    reader.onerror = () =>
      reject(new Error("Görsel önizleme okunurken hata oluştu."));
    reader.readAsDataURL(blob);
  });
}

function loadHtmlImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          "Seçilen dosya geçerli bir fotoğraf olarak çözümlenemedi. Lütfen başka bir fotoğraf deneyin.",
        ),
      );
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(
            new Error(
              "Tarayıcınız fotoğrafı WebP formatına dönüştürürken hata bildirdi.",
            ),
          );
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality,
    );
  });
}

/**
 * İstemci tarafında fotoğrafı en fazla 1600px boyuta ölçekler ve WebP formatına sıkıştırır.
 * Sonuç 5 MB sunucu limitinin altında garanti edilir (.cursor/rules/02-performance.mdc #2).
 */
export async function compressImageFileToWebp(
  sourceFile: File,
  options?: {
    maxDimension?: number;
    quality?: number;
  },
): Promise<CompressedWebpImageResult> {
  const precheck = validateClientSelectedImageFile(sourceFile);
  if (!precheck.ok) {
    throw new Error(precheck.message);
  }

  const img = await loadHtmlImageFromFile(sourceFile);
  const target = computeTargetDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    options?.maxDimension ?? DEFAULT_WEBP_MAX_DIMENSION,
  );

  const canvas = document.createElement("canvas");
  canvas.width = target.width;
  canvas.height = target.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Görsel sıkıştırma tuvali başlatılamadı.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, target.width, target.height);

  let blob = await canvasToWebpBlob(
    canvas,
    options?.quality ?? DEFAULT_WEBP_QUALITY,
  );

  // Hâlâ hedef optimize boyutun (~1.5 MB) üzerindeyse ikinci kademe kaliteyle sıkıştır
  if (blob.size > TARGET_OPTIMIZED_IMAGE_BYTES) {
    blob = await canvasToWebpBlob(canvas, FALLBACK_WEBP_QUALITY);
  }

  if (blob.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(
      "Fotoğraf WebP sıkıştırmasına rağmen 5 MB sınırını aşıyor. Lütfen daha düşük çözünürlüklü bir fotoğraf seçin.",
    );
  }

  const webpName = normalizeWebpFileName(sourceFile.name);
  const webpFile = new File([blob], webpName, {
    type: "image/webp",
    lastModified: Date.now(),
  });
  const previewDataUrl = await blobToDataUrl(blob);

  return {
    file: webpFile,
    blob,
    previewDataUrl,
    width: target.width,
    height: target.height,
    originalBytes: sourceFile.size,
    compressedBytes: webpFile.size,
    savingsPercent: calculateCompressionSavings(sourceFile.size, webpFile.size),
    mimeType: "image/webp",
  };
}
