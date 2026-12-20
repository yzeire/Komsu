import "server-only";
import { createHash } from "node:crypto";
import { GoogleGenAI, Type } from "@google/genai";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import type { AllowedImageMimeType } from "@/lib/security/image-validator";
import { containsExactStreetAddress } from "@/lib/security/location-privacy";
import {
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  type ItemCategoryValue,
  type ItemConditionValue,
  type ItemSharingTypeValue,
} from "@/lib/validations/enums";
import {
  aiVisionSuggestionSchema,
  EMBEDDING_DIMENSIONS,
  type AiVisionSuggestion,
} from "@/lib/validations/item-ai";

export const GEMINI_VISION_MODEL = "gemini-2.0-flash";
export const GEMINI_EMBEDDING_MODEL = "text-embedding-004";

export interface GeminiLikeClient {
  models: {
    generateContent: (params: {
      model: string;
      contents: unknown;
      config?: Record<string, unknown>;
    }) => Promise<{ text?: string }>;
    embedContent: (params: {
      model: string;
      contents: unknown;
      config?: Record<string, unknown>;
    }) => Promise<{ embeddings?: Array<{ values?: number[] }> }>;
  };
}

export interface VisionAnalysisOutcome {
  suggestion: AiVisionSuggestion;
  provider: "gemini-vision" | "local-heuristic-fallback";
  model: string;
}

export interface ItemEmbeddingOutcome {
  values: number[];
  pgVectorLiteral: string;
  provider: "gemini-embedding" | "local-semantic-fallback";
  dimensions: 768;
}

let cachedGenAiClient: GoogleGenAI | null | undefined;

export function isGeminiApiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(
    key &&
      key.length >= 12 &&
      !key.includes("your-gemini-api-key") &&
      !key.includes("AIzaSy-placeholder"),
  );
}

function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiApiConfigured()) {
    return null;
  }
  if (cachedGenAiClient !== undefined) {
    return cachedGenAiClient;
  }
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  cachedGenAiClient = new GoogleGenAI({ apiKey });
  return cachedGenAiClient;
}

const HEURISTIC_PROFILES: ReadonlyArray<{
  keywords: readonly string[];
  category: ItemCategoryValue;
  title: string;
  description: string;
  condition: ItemConditionValue;
  tags: string[];
  altText: string;
}> = [
  {
    keywords: [
      "matkap",
      "drill",
      "bosch",
      "tornavida",
      "tamir",
      "alet",
      "tester",
    ],
    category: "TOOLS",
    title: "Darbeli Matkap ve Tamirat Uç Seti",
    description:
      "Evdeki raf, perde ve mobilya montajı işleri için bakımlı darbeli matkap. Temel duvar ve ahşap uçlarıyla birlikte komşularla paylaşıma uygundur.",
    condition: "GOOD",
    tags: ["matkap", "tamirat", "el-aleti", "montaj"],
    altText: "Taşıma çantalı darbeli matkap ve uç seti",
  },
  {
    keywords: ["merdiven", "ladder", "basamak"],
    category: "TOOLS",
    title: "Katlanır Alüminyum Ev Merdiveni",
    description:
      "Perde asma, ampul değiştirme ve dolap üstü düzenleme işleri için hafif, kaymaz basamaklı katlanır ev merdiveni.",
    condition: "GOOD",
    tags: ["merdiven", "ev-bakimi", "tamirat", "katlanir"],
    altText: "Katlanır alüminyum çok basamaklı ev merdiveni",
  },
  {
    keywords: ["cadir", "çadır", "tent", "kamp", "uyku", "outdoor", "termos"],
    category: "CAMPING",
    title: "Su Geçirmez Kamp Çadırı",
    description:
      "Hafta sonu doğa yürüyüşleri ve kamp etkinlikleri için kurulumu pratik, taşıma çantalı su geçirmez kamp çadırı.",
    condition: "LIKE_NEW",
    tags: ["kamp", "cadir", "doga", "outdoor"],
    altText: "Taşıma çantalı su geçirmez kamp çadırı",
  },
  {
    keywords: ["bisiklet", "bike", "top", "raket", "pilates", "dambil", "spor"],
    category: "SPORTS",
    title: "Kondisyon ve Spor Ekipmanı",
    description:
      "Düzenli bakımı yapılmış, kısa süreli antrenman ve hafta sonu aktiviteleri için ödünç verilebilecek spor ekipmanı.",
    condition: "GOOD",
    tags: ["spor", "egzersiz", "kondisyon", "aktivite"],
    altText: "Kullanıma hazır temiz spor ve egzersiz ekipmanı",
  },
  {
    keywords: [
      "kitap",
      "book",
      "roman",
      "ders",
      "not",
      "ansiklopedi",
      "kpss",
      "yks",
    ],
    category: "BOOKS",
    title: "Okuma Kitabı / Ders Kaynağı",
    description:
      "Sayfaları temiz ve yıpranmamış kitap/ders materyali. Okuduktan sonra diğer komşuların da faydalanabilmesi için paylaşıma açıktır.",
    condition: "LIKE_NEW",
    tags: ["kitap", "okuma", "egitim", "kutuphane"],
    altText: "Temiz durumda kitap veya ders materyali kapağı",
  },
  {
    keywords: [
      "blender",
      "mikser",
      "kahve",
      "tost",
      "mutfak",
      "tencere",
      "kek",
    ],
    category: "KITCHEN",
    title: "Pratik Mutfak Yardımcı Gereci",
    description:
      "Misafir ağırlama ve özel tarifler için temiz kullanılmış, sorunsuz çalışan pratik mutfak gereci.",
    condition: "LIKE_NEW",
    tags: ["mutfak", "pisirme", "ev-gereci", "ikram"],
    altText: "Tezgâh üstü temiz mutfak ekipmanı",
  },
  {
    keywords: ["bebek", "puset", "cocuk", "çocuk", "oyuncak", "mama"],
    category: "BABY_KIDS",
    title: "Temiz Bebek ve Çocuk Gereci",
    description:
      "Hijyenik şekilde korunmuş, sağlam ve güvenli bebek/çocuk kullanım eşyası. Mahalledeki ailelerle dayanışma için paylaşıma hazır.",
    condition: "LIKE_NEW",
    tags: ["bebek", "cocuk", "aile", "dayanisma"],
    altText: "Temiz ve bakımlı bebek veya çocuk eşyası",
  },
  {
    keywords: ["supurge", "süpürge", "buhar", "temizlik", "hali", "ütü", "utu"],
    category: "CLEANING",
    title: "Buharlı / Derin Temizlik Ekipmanı",
    description:
      "Mevsimlik detaylı ev ve koltuk temizliği için yüksek performanslı, tüm aparatları tam temizlik cihazı.",
    condition: "GOOD",
    tags: ["temizlik", "ev-bakimi", "hijyen", "cihaz"],
    altText: "Ev tipi detaylı temizlik cihazı ve aparatları",
  },
  {
    keywords: [
      "bahce",
      "bahçe",
      "saksi",
      "budama",
      "hortum",
      "balkon",
      "toprak",
    ],
    category: "GARDEN",
    title: "Bahçe ve Balkon Bakım Ekipmanı",
    description:
      "Saksı değişimi, budama ve balkon bitkilerinin bakımı için pratik bahçe el ekipmanı.",
    condition: "GOOD",
    tags: ["bahce", "balkon", "bitki", "bakim"],
    altText: "Bahçe ve balkon bitki bakım ekipmanı",
  },
  {
    keywords: [
      "projektor",
      "projektör",
      "kamera",
      "hoparlor",
      "elektronik",
      "kablo",
      "sarj",
    ],
    category: "ELECTRONICS",
    title: "Taşınabilir Elektronik Cihaz",
    description:
      "Film geceleri, sunumlar veya kısa süreli kullanım için tüm bağlantı kablolarıyla birlikte sorunsuz çalışan elektronik ekipman.",
    condition: "GOOD",
    tags: ["elektronik", "teknoloji", "sunum", "etkinlik"],
    altText: "Çalışır durumda taşınabilir elektronik cihaz",
  },
];

export function buildHeuristicVisionSuggestion(params: {
  fileName?: string;
  hintText?: string;
}): AiVisionSuggestion {
  const haystack = `${params.fileName ?? ""} ${params.hintText ?? ""}`
    .toLocaleLowerCase("tr-TR")
    .trim();

  for (const profile of HEURISTIC_PROFILES) {
    if (profile.keywords.some((kw) => haystack.includes(kw))) {
      return aiVisionSuggestionSchema.parse({
        title: profile.title,
        category: profile.category,
        description: profile.description,
        condition: profile.condition,
        tags: profile.tags,
        altText: profile.altText,
        confidence: 0.86,
      });
    }
  }

  return aiVisionSuggestionSchema.parse({
    title: "Paylaşıma Uygun Ev & Yaşam Eşyası",
    description:
      "Temiz ve çalışır durumda, mahalledeki komşuların kısa süreli ihtiyaçları için ödünç verilebilecek kullanışlı ev eşyası.",
    category: "OTHER",
    condition: "GOOD",
    tags: ["komsu-paylasimi", "dayanisma", "ev-esyasi"],
    altText: "Komşu paylaşımına açılan kullanılabilir ev eşyası fotoğrafı",
    confidence: 0.72,
  });
}

function sanitizeAiGeneratedText(value: string, fallback: string): string {
  const cleaned = value.trim().replace(/\s+/g, " ");
  if (!cleaned || containsExactStreetAddress(cleaned)) {
    return fallback;
  }
  return cleaned;
}

/**
 * Google Gemini Vision (`gemini-2.0-flash`) ile eşya fotoğrafından
 * Türkçe başlık, kategori, açıklama, durum, etiket ve erişilebilir `altText` üretir.
 */
export async function analyzeItemPhotoWithGemini(
  params: {
    bytes: Uint8Array;
    mimeType: AllowedImageMimeType;
    fileName?: string;
    hintText?: string;
  },
  injectedClient?: GeminiLikeClient | null,
): Promise<VisionAnalysisOutcome> {
  const client =
    injectedClient !== undefined ? injectedClient : getGeminiClient();

  if (!client) {
    return {
      suggestion: buildHeuristicVisionSuggestion({
        fileName: params.fileName,
        hintText: params.hintText,
      }),
      provider: "local-heuristic-fallback",
      model: "komsu-local-vision-v1",
    };
  }

  const base64Image = Buffer.from(params.bytes).toString("base64");
  const promptText = [
    "Sen KOMŞU mahalle dayanışma platformunun Türkçe görsel eşya tanıma asistanısın.",
    "Fotoğraftaki paylaşıma uygun eşyayı analiz et ve komşular için sıcak, net, doğru Türkçe ilan önerisi üret.",
    "KURALLAR:",
    "1. Asla kişi adı, telefon, plaka, sokak, apartman veya daire numarası gibi kişisel veri (PII) yazma.",
    `2. category alanı yalnızca şu değerlerden biri olmalıdır: ${ITEM_CATEGORIES.join(", ")}.`,
    `3. condition alanı yalnızca şu değerlerden biri olmalıdır: ${ITEM_CONDITIONS.join(", ")}.`,
    "4. tags alanına eşyayı aramada bulmayı kolaylaştıracak 3 ila 6 adet Türkçe küçük harfli etiket ekle.",
    "5. altText alanına görme engelli komşular için fotoğrafı betimleyen kısa Türkçe cümle yaz.",
    params.hintText?.trim()
      ? `Kullanıcının ek ipucu: ${params.hintText.trim().slice(0, 140)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response = await client.models.generateContent({
      model: GEMINI_VISION_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: params.mimeType,
                data: base64Image,
              },
            },
            {
              text: promptText,
            },
          ],
        },
      ],
      config: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: {
              type: Type.STRING,
              enum: [...ITEM_CATEGORIES],
            },
            description: { type: Type.STRING },
            condition: {
              type: Type.STRING,
              enum: [...ITEM_CONDITIONS],
            },
            tags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            altText: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: [
            "title",
            "category",
            "description",
            "condition",
            "tags",
            "altText",
            "confidence",
          ],
        },
      },
    });

    const rawJson = response.text?.trim();
    if (!rawJson) {
      throw new Error("Gemini Vision boş yanıt döndürdü.");
    }

    const parsedObj = JSON.parse(rawJson) as Record<string, unknown>;
    const fallback = buildHeuristicVisionSuggestion({
      fileName: params.fileName,
      hintText: params.hintText,
    });

    const validated = aiVisionSuggestionSchema.parse({
      title: sanitizeAiGeneratedText(
        typeof parsedObj.title === "string" ? parsedObj.title : "",
        fallback.title,
      ),
      category: parsedObj.category,
      description: sanitizeAiGeneratedText(
        typeof parsedObj.description === "string" ? parsedObj.description : "",
        fallback.description,
      ),
      condition: parsedObj.condition,
      tags: Array.isArray(parsedObj.tags) ? parsedObj.tags : fallback.tags,
      altText: sanitizeAiGeneratedText(
        typeof parsedObj.altText === "string" ? parsedObj.altText : "",
        fallback.altText,
      ),
      confidence:
        typeof parsedObj.confidence === "number"
          ? Math.max(0, Math.min(1, parsedObj.confidence))
          : 0.85,
    });

    return {
      suggestion: validated,
      provider: "gemini-vision",
      model: GEMINI_VISION_MODEL,
    };
  } catch {
    return {
      suggestion: buildHeuristicVisionSuggestion({
        fileName: params.fileName,
        hintText: params.hintText,
      }),
      provider: "local-heuristic-fallback",
      model: "komsu-local-vision-v1",
    };
  }
}

export function buildItemEmbeddingDocumentText(input: {
  title: string;
  description: string;
  category: ItemCategoryValue;
  condition?: ItemConditionValue;
  sharingType?: ItemSharingTypeValue;
  tags?: readonly string[];
}): string {
  const categoryLabel = ITEM_CATEGORY_LABELS[input.category];
  const tagLine =
    input.tags && input.tags.length > 0
      ? `Etiketler: ${input.tags.join(", ")}`
      : "";

  return [
    `Eşya: ${input.title.trim()}`,
    `Kategori: ${categoryLabel} (${input.category})`,
    `Açıklama: ${input.description.trim()}`,
    tagLine,
  ]
    .filter(Boolean)
    .join("\n");
}

export function normalizeVectorL2(values: readonly number[]): number[] {
  let sumSq = 0;
  for (const v of values) {
    if (!Number.isFinite(v)) {
      throw new Error("Embedding vektörü geçersiz sayısal değer içeriyor.");
    }
    sumSq += v * v;
  }

  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-12) {
    return values.map((_, idx) => (idx === 0 ? 1 : 0));
  }

  return values.map((v) => Number((v / norm).toFixed(6)));
}

export function formatPgVectorLiteral(values: readonly number[]): string {
  if (values.length !== EMBEDDING_DIMENSIONS) {
    throw new RangeError(
      `pgvector sütunu ${EMBEDDING_DIMENSIONS} boyut bekliyor, gelen boyut: ${values.length}.`,
    );
  }

  for (const v of values) {
    if (!Number.isFinite(v)) {
      throw new Error("pgvector dizgesinde NaN veya Infinity kullanılamaz.");
    }
  }

  return `[${values.map((v) => Number(v.toFixed(6))).join(",")}]`;
}

/**
 * Türkçe kelime köklerini ve karakter n-gramlarını 768 boyutlu birim küreye
 * izdüşüren deterministik yerel semantik vektör üreticisi (GEMINI_API_KEY yokken kullanılır).
 */
export function buildDeterministicSemanticVector768(text: string): number[] {
  const raw = new Float64Array(EMBEDDING_DIMENSIONS);
  const normalized = text
    .toLocaleLowerCase("tr-TR")
    .replace(/[^a-z0-9çğıöşü\s-]/g, " ")
    .trim();

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 2);
  const features: string[] = [...tokens];

  for (const token of tokens) {
    if (token.length >= 4) {
      features.push(token.slice(0, 4));
    }
    for (let i = 0; i <= token.length - 3; i += 1) {
      features.push(`g:${token.slice(i, i + 3)}`);
    }
  }

  if (features.length === 0) {
    features.push("komsu-esya");
  }

  for (const feat of features) {
    const digest = createHash("sha256").update(feat).digest();
    for (let k = 0; k < 6; k += 1) {
      const offset = k * 4;
      const idx =
        ((digest[offset]! << 8) | digest[offset + 1]!) % EMBEDDING_DIMENSIONS;
      const sign = (digest[offset + 2]! & 1) === 0 ? 1 : -1;
      const weight = 0.5 + (digest[offset + 3]! / 255) * 0.5;
      raw[idx]! += sign * weight;
    }
  }

  return normalizeVectorL2(Array.from(raw));
}

/**
 * Eşya başlık, kategori, açıklama ve etiketlerinden 768 boyutlu `pgvector`
 * embedding üretir (`text-embedding-004` + L2 normalizasyonu).
 */
export async function generateItemEmbedding768(
  input: {
    title: string;
    description: string;
    category: ItemCategoryValue;
    condition?: ItemConditionValue;
    sharingType?: ItemSharingTypeValue;
    tags?: readonly string[];
  },
  injectedClient?: GeminiLikeClient | null,
): Promise<ItemEmbeddingOutcome> {
  const docText = buildItemEmbeddingDocumentText(input);
  const client =
    injectedClient !== undefined ? injectedClient : getGeminiClient();

  if (client) {
    try {
      const res = await client.models.embedContent({
        model: GEMINI_EMBEDDING_MODEL,
        contents: [docText],
        config: {
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      const rawValues = res.embeddings?.[0]?.values;
      if (
        Array.isArray(rawValues) &&
        rawValues.length === EMBEDDING_DIMENSIONS &&
        rawValues.every((n) => typeof n === "number" && Number.isFinite(n))
      ) {
        const normalized = normalizeVectorL2(rawValues);
        return {
          values: normalized,
          pgVectorLiteral: formatPgVectorLiteral(normalized),
          provider: "gemini-embedding",
          dimensions: EMBEDDING_DIMENSIONS,
        };
      }
    } catch {
      // Ağ / kota kesintisinde ilan kaydının başarısız olmaması için deterministik semantik vektöre düş
    }
  }

  const fallbackValues = buildDeterministicSemanticVector768(docText);
  return {
    values: fallbackValues,
    pgVectorLiteral: formatPgVectorLiteral(fallbackValues),
    provider: "local-semantic-fallback",
    dimensions: EMBEDDING_DIMENSIONS,
  };
}

/**
 * Doğal dil arama sorgusunu ("hafta sonu kamp için mat ve çadır")
 * 768 boyutlu `pgvector` arama vektörüne dönüştürür.
 */
export async function generateQueryEmbedding768(
  queryText: string,
  injectedClient?: GeminiLikeClient | null,
): Promise<ItemEmbeddingOutcome> {
  const cleaned = queryText.trim();
  const client =
    injectedClient !== undefined ? injectedClient : getGeminiClient();

  if (client && cleaned.length > 0) {
    try {
      const res = await client.models.embedContent({
        model: GEMINI_EMBEDDING_MODEL,
        contents: [cleaned],
        config: {
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      const rawValues = res.embeddings?.[0]?.values;
      if (
        Array.isArray(rawValues) &&
        rawValues.length === EMBEDDING_DIMENSIONS &&
        rawValues.every((n) => typeof n === "number" && Number.isFinite(n))
      ) {
        const normalized = normalizeVectorL2(rawValues);
        return {
          values: normalized,
          pgVectorLiteral: formatPgVectorLiteral(normalized),
          provider: "gemini-embedding",
          dimensions: EMBEDDING_DIMENSIONS,
        };
      }
    } catch {
      // Ağ / kota kesintisinde arama deneyimini kesintiye uğratmadan yerel semantik vektöre düş
    }
  }

  const fallbackValues = buildDeterministicSemanticVector768(cleaned);
  return {
    values: fallbackValues,
    pgVectorLiteral: formatPgVectorLiteral(fallbackValues),
    provider: "local-semantic-fallback",
    dimensions: EMBEDDING_DIMENSIONS,
  };
}

/**
 * İki normalize edilmiş 768 boyutlu vektör arasındaki kosinüs benzerliğini [0, 1] aralığında hesaplar.
 */
export function computeCosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length === 0 || a.length !== b.length) {
    return 0;
  }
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
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 1e-12) {
    return 0;
  }
  return Math.max(0, Math.min(1, dot / denom));
}
