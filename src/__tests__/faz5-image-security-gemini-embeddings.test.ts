import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ItemPhotoDropzone } from "@/components/items/item-photo-dropzone";
import { ItemStepper } from "@/components/items/item-stepper";
import {
  analyzeItemPhotoWithGemini,
  formatPgVectorLiteral,
  generateItemEmbedding768,
  type GeminiLikeClient,
} from "@/lib/ai/gemini-item-service";
import {
  calculateCompressionSavings,
  computeTargetDimensions,
  normalizeWebpFileName,
  validateClientSelectedImageFile,
} from "@/lib/media/client-image-compressor";
import {
  buildSafeItemImageStoragePath,
  detectImageMimeFromMagicBytes,
  isOwnedItemStoragePath,
  verifyUploadedImageBuffer,
} from "@/lib/security/image-validator";
import { MAX_IMAGE_SIZE_BYTES } from "@/lib/validations/enums";

function createValidWebpVp8xBytes(width = 1200, height = 900): Uint8Array {
  const buf = new Uint8Array(36);
  // "RIFF"
  buf.set([0x52, 0x49, 0x46, 0x46], 0);
  // file size placeholder
  buf.set([0x1c, 0x00, 0x00, 0x00], 4);
  // "WEBP" + "VP8X"
  buf.set([0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58], 8);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  buf[24] = wMinus1 & 0xff;
  buf[25] = (wMinus1 >> 8) & 0xff;
  buf[26] = (wMinus1 >> 16) & 0xff;
  buf[27] = hMinus1 & 0xff;
  buf[28] = (hMinus1 >> 8) & 0xff;
  buf[29] = (hMinus1 >> 16) & 0xff;
  return buf;
}

function createValidPngBytes(width = 800, height = 600): Uint8Array {
  const buf = new Uint8Array(32);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

describe("Faz 5 — Görsel Yükleme Güvenliği (MIME, Boyut, Magic-Bytes & Path Traversal)", () => {
  it("gerçek WebP ve PNG binary imzalarını doğrular ve genişlik/yükseklik bilgisini okur", () => {
    const webpBytes = createValidWebpVp8xBytes(1280, 960);
    expect(detectImageMimeFromMagicBytes(webpBytes)).toBe("image/webp");

    const webpRes = verifyUploadedImageBuffer({
      fileName: "matkap.webp",
      declaredMimeType: "image/webp",
      bytes: webpBytes,
    });
    expect(webpRes.ok).toBe(true);
    if (webpRes.ok) {
      expect(webpRes.detectedMimeType).toBe("image/webp");
      expect(webpRes.width).toBe(1280);
      expect(webpRes.height).toBe(960);
    }

    const pngBytes = createValidPngBytes(640, 480);
    const pngRes = verifyUploadedImageBuffer({
      fileName: "cadir.png",
      declaredMimeType: "image/png",
      bytes: pngBytes,
    });
    expect(pngRes.ok).toBe(true);
    if (pngRes.ok) {
      expect(pngRes.width).toBe(640);
      expect(pngRes.height).toBe(480);
    }
  });

  it(".webp uzantılı sahte HTML/script dosyalarını, 5 MB üzeri görselleri ve path traversal yollarını reddeder", () => {
    const spoofedHtml = new TextEncoder().encode(
      "<html><script>alert('xss')</script></html>",
    );
    const spoofCheck = verifyUploadedImageBuffer({
      fileName: "zararli.webp",
      declaredMimeType: "image/webp",
      bytes: spoofedHtml,
    });
    expect(spoofCheck.ok).toBe(false);
    if (!spoofCheck.ok) {
      expect(spoofCheck.code).toBe("MAGIC_BYTES_MISMATCH");
    }

    const oversized = new Uint8Array(MAX_IMAGE_SIZE_BYTES + 10);
    oversized.set(createValidWebpVp8xBytes(), 0);
    const sizeCheck = verifyUploadedImageBuffer({
      fileName: "buyuk.webp",
      declaredMimeType: "image/webp",
      bytes: oversized,
    });
    expect(sizeCheck.ok).toBe(false);
    if (!sizeCheck.ok) {
      expect(sizeCheck.code).toBe("FILE_TOO_LARGE");
    }

    const ownerId = "11111111-1111-4111-8111-111111111111";
    const otherUserId = "22222222-2222-4222-8222-222222222222";
    const safePath = buildSafeItemImageStoragePath({
      ownerId,
      imageId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
      extension: ".webp",
    });

    expect(isOwnedItemStoragePath(ownerId, safePath)).toBe(true);
    expect(isOwnedItemStoragePath(otherUserId, safePath)).toBe(false);
    expect(
      isOwnedItemStoragePath(ownerId, `${ownerId}/../${otherUserId}/hack.webp`),
    ).toBe(false);
  });

  it("istemci WebP boyutlandırma ve sıkıştırma ön-kontrollerini doğru hesaplar", () => {
    const resized = computeTargetDimensions(4000, 3000, 1600);
    expect(resized).toEqual({ width: 1600, height: 1200, wasResized: true });

    const untouched = computeTargetDimensions(1024, 768, 1600);
    expect(untouched).toEqual({ width: 1024, height: 768, wasResized: false });

    expect(calculateCompressionSavings(2_000_000, 400_000)).toBe(80);
    expect(normalizeWebpFileName("Bosch Matkap Fotoğrafı (1).JPG")).toBe(
      "bosch-matkap-foto-raf-1.webp",
    );

    expect(
      validateClientSelectedImageFile({
        name: "dosya.svg",
        type: "image/svg+xml",
        size: 12_000,
      }).ok,
    ).toBe(false);
  });
});

describe("Faz 5 — Google Gemini Vision Analizi ve 768 Boyutlu pgvector Embedding", () => {
  it("Gemini Vision JSON çıktısını doğrular ve olası açık adres sızıntılarını otomatik temizler", async () => {
    const mockClient: GeminiLikeClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            title: "Bosch Darbeli Matkap Seti",
            category: "TOOLS",
            description:
              "Evdeki raf ve perde montajı işleri için çantalı darbeli matkap ve uç seti.",
            condition: "LIKE_NEW",
            tags: ["#Matkap", "Tamirat İşi", "montaj"],
            altText: "Yeşil gövdeli darbeli matkap ve uç çantası",
            confidence: 0.94,
          }),
        }),
        embedContent: async () => ({ embeddings: [] }),
      },
    };

    const result = await analyzeItemPhotoWithGemini(
      {
        bytes: createValidWebpVp8xBytes(),
        mimeType: "image/webp",
        fileName: "matkap.webp",
      },
      mockClient,
    );

    expect(result.provider).toBe("gemini-vision");
    expect(result.suggestion.category).toBe("TOOLS");
    expect(result.suggestion.condition).toBe("LIKE_NEW");
    expect(result.suggestion.tags).toContain("matkap");
    expect(result.suggestion.confidence).toBe(0.94);

    // Açık adres sızıntısı içeren yanıt gelirse güvenli fallback metnine düşürülür
    const leakyClient: GeminiLikeClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            title: "Moda Caddesi No: 42 Daire: 5 Matkap",
            category: "TOOLS",
            description:
              "Bahariye Sokak No: 14 Kat 3 adresinden teslim matkap.",
            condition: "GOOD",
            tags: ["matkap", "tamirat"],
            altText: "Darbeli matkap fotoğrafı",
            confidence: 0.88,
          }),
        }),
        embedContent: async () => ({ embeddings: [] }),
      },
    };

    const sanitizedRes = await analyzeItemPhotoWithGemini(
      {
        bytes: createValidWebpVp8xBytes(),
        mimeType: "image/webp",
        fileName: "matkap.webp",
      },
      leakyClient,
    );
    expect(sanitizedRes.suggestion.title).not.toContain("No: 42");
    expect(sanitizedRes.suggestion.description).not.toContain("No: 14");
  });

  it("768 boyutlu L2-normalize pgvector embedding üretir ve semantik yakınlığı korur", async () => {
    const raw768 = Array.from({ length: 768 }, (_, idx) =>
      Math.cos(idx * 0.05),
    );
    const mockEmbedClient: GeminiLikeClient = {
      models: {
        generateContent: async () => ({ text: "" }),
        embedContent: async () => ({
          embeddings: [{ values: raw768 }],
        }),
      },
    };

    const geminiEmb = await generateItemEmbedding768(
      {
        title: "Bosch Darbeli Matkap",
        description: "Duvar delme ve montaj için darbeli matkap",
        category: "TOOLS",
        tags: ["matkap", "montaj"],
      },
      mockEmbedClient,
    );

    expect(geminiEmb.provider).toBe("gemini-embedding");
    expect(geminiEmb.values).toHaveLength(768);
    expect(geminiEmb.pgVectorLiteral.startsWith("[")).toBe(true);
    expect(geminiEmb.pgVectorLiteral.endsWith("]")).toBe(true);

    const norm = Math.sqrt(geminiEmb.values.reduce((acc, v) => acc + v * v, 0));
    expect(norm).toBeCloseTo(1, 3);

    expect(() => formatPgVectorLiteral([0.1, 0.2])).toThrow(/768/);

    // Yerel semantik yedek vektörlerde matkap <-> tamirat matkabı benzerliği, bebek pusetinden yüksek olmalıdır
    const drillA = await generateItemEmbedding768(
      {
        title: "Darbeli Matkap ve Uç Seti",
        description: "Raf ve perde montajı için elektrikli tamirat matkabı",
        category: "TOOLS",
        tags: ["matkap", "tamirat", "montaj"],
      },
      null,
    );
    const drillB = await generateItemEmbedding768(
      {
        title: "Şarjlı Matkap Tornavida",
        description: "Mobilya montajı ve ev tamiratı için şarjlı matkap",
        category: "TOOLS",
        tags: ["matkap", "montaj"],
      },
      null,
    );
    const babyStroller = await generateItemEmbedding768(
      {
        title: "Katlanır Bebek Arabası Puset",
        description: "Yenidoğan ve çocuk yürüyüşleri için hafif bebek puseti",
        category: "BABY_KIDS",
        tags: ["bebek", "puset", "cocuk"],
      },
      null,
    );

    const simRelated = cosineSimilarity(drillA.values, drillB.values);
    const simUnrelated = cosineSimilarity(drillA.values, babyStroller.values);
    expect(simRelated).toBeGreaterThan(simUnrelated);
  });

  it("3 adımlı Stepper ve Fotoğraf Sürükle-Bırak alanını WCAG erişilebilir SSR çıktısıyla render eder", () => {
    const stepperHtml = renderToStaticMarkup(
      React.createElement(ItemStepper, { currentStep: 1 }),
    );
    expect(stepperHtml).toContain('aria-current="step"');
    expect(stepperHtml).toContain("1. Fotoğraf &amp; AI Önerisi");
    expect(stepperHtml).toContain("2. Paylaşım Koşulları");
    expect(stepperHtml).toContain("3. Yaklaşık Konum &amp; Yayınla");

    const dropzoneHtml = renderToStaticMarkup(
      React.createElement(ItemPhotoDropzone, {
        uploadedImage: null,
        previewUrl: null,
        stage: "analyzing",
        compressionStats: null,
        aiSuggestion: null,
        aiApplied: false,
        onFileSelected: () => {},
        onApplyAiSuggestion: () => {},
      }),
    );
    expect(dropzoneHtml).toContain("Gemini Vision fotoğrafı analiz ediyor");
    expect(dropzoneHtml).toContain('role="status"');
  });
});
