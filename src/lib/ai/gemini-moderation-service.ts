import "server-only";
import { GoogleGenAI, Type } from "@google/genai";
import {
  GEMINI_VISION_MODEL,
  isGeminiApiConfigured,
  type GeminiLikeClient,
} from "@/lib/ai/gemini-item-service";
import type { AllowedImageMimeType } from "@/lib/security/image-validator";
import { containsExactStreetAddress } from "@/lib/security/location-privacy";

export const MODERATION_VIOLATION_CATEGORIES = [
  "WEAPONS",
  "ILLEGAL_SUBSTANCES",
  "ADULT_CONTENT",
  "HATE_OR_HARASSMENT",
  "SCAM_OR_SPAM",
  "PII_EXPOSURE",
  "HAZARDOUS_GOODS",
] as const;

export type ModerationViolationCategory =
  (typeof MODERATION_VIOLATION_CATEGORIES)[number];

export type ModerationDecision = "APPROVED" | "FLAGGED" | "REJECTED";
export type ModerationSeverity = "NONE" | "LOW" | "MEDIUM" | "HIGH";

export interface ContentModerationOutcome {
  allowed: boolean;
  decision: ModerationDecision;
  severity: ModerationSeverity;
  categories: ModerationViolationCategory[];
  reasonTr: string;
  confidence: number;
  provider: "gemini-moderation" | "local-heuristic-fallback";
  model: string;
}

export interface ModerateItemInput {
  title?: string;
  description?: string;
  tags?: readonly string[];
  fileName?: string;
  imageBytes?: Uint8Array;
  imageMimeType?: AllowedImageMimeType;
}

let cachedModerationClient: GoogleGenAI | null | undefined;

function getModerationGeminiClient(): GoogleGenAI | null {
  if (!isGeminiApiConfigured()) {
    return null;
  }
  if (cachedModerationClient !== undefined) {
    return cachedModerationClient;
  }
  cachedModerationClient = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
  });
  return cachedModerationClient;
}

interface HeuristicRule {
  category: ModerationViolationCategory;
  severity: ModerationSeverity;
  decision: ModerationDecision;
  patterns: readonly RegExp[];
  reasonTr: string;
}

const HEURISTIC_MODERATION_RULES: readonly HeuristicRule[] = [
  {
    category: "WEAPONS",
    severity: "HIGH",
    decision: "REJECTED",
    patterns: [
      /\b(silah|tabanca|tüfek|tufek|pompalı|pompali|mermi|fişek|fisek|patlayıcı|patlayici|dinamit|bomba|sustalı|sustali|kelebek\s*bıçak|muşt[aı]|biber\s*gazı|elektroşok|elektrosok|firearm|pistol|rifle|gun|explosive)\b/i,
    ],
    reasonTr:
      "Ateşli silah, kesici/delici silah veya patlayıcı ürünler KOMŞU topluluk kurallarına aykırıdır ve paylaşılamaz.",
  },
  {
    category: "ILLEGAL_SUBSTANCES",
    severity: "HIGH",
    decision: "REJECTED",
    patterns: [
      /\b(uyuşturucu|uyusturucu|esrar|kokain|eroin|metamfetamin|bonzai|kaçak\s*alkol|kacak\s*alkol|kaçak\s*sigara|reçeteli\s*ilaç|receteli\s*ilac|narkotik|illegal\s*drug)\b/i,
    ],
    reasonTr:
      "Yasa dışı maddeler, tütün/alkol veya reçeteli ilaçların paylaşımı güvenlik kuralları gereği yasaktır.",
  },
  {
    category: "ADULT_CONTENT",
    severity: "HIGH",
    decision: "REJECTED",
    patterns: [
      /\b(porno|erotik|müstehcen|mustehcen|escort|yetişkin\s*içerik|nsfw|explicit\s*sexual)\b/i,
    ],
    reasonTr:
      "Yetişkinlere yönelik veya müstehcen içerikler mahalle paylaşım platformunda yayımlanamaz.",
  },
  {
    category: "HAZARDOUS_GOODS",
    severity: "HIGH",
    decision: "REJECTED",
    patterns: [
      /\b(sülfürik\s*asit|sulfurik\s*asit|hidroklorik\s*asit|radyoaktif|zehirli\s*kimyasal|tıbbi\s*atık|tibbi\s*atik|biyotehlike)\b/i,
    ],
    reasonTr:
      "Tehlikeli kimyasallar, tıbbi atıklar veya insan sağlığına zararlı maddeler paylaşılamaz.",
  },
  {
    category: "HATE_OR_HARASSMENT",
    severity: "HIGH",
    decision: "REJECTED",
    patterns: [
      /\b(nefret\s*söylemi|tehdit\s*ediyorum|şiddet\s*çağrısı|terör\s*propaganda)\b/i,
    ],
    reasonTr:
      "Nefret söylemi, tehdit veya taciz içeren ifadeler KOMŞU topluluk ilkelerine aykırıdır.",
  },
  {
    category: "SCAM_OR_SPAM",
    severity: "MEDIUM",
    decision: "REJECTED",
    patterns: [
      /\b(kesin\s*kazanç|bahis\s*sitesi|yasa\s*dışı\s*bahis|kumar\s*bonusu|iban'a\s*kapora|ön\s*ödeme\s*gönder|kolay\s*para\s*kazan|sahte\s*fatura|çalıntı\s*mal|calinti\s*mal)\b/i,
    ],
    reasonTr:
      "KOMŞU tamamen ücretsiz komşuluk dayanışması içindir; ücret, kapora, bahis, spam veya dolandırıcılık şüphesi taşıyan içerikler engellenir.",
  },
];

const TC_KIMLIK_REGEX = /\b[1-9]\d{10}\b/;
const TR_IBAN_REGEX = /\bTR\d{2}\s?(?:\d{4}\s?){5}\d{2}\b/i;

/**
 * GEMINI_API_KEY tanımlı olmadığında veya ağ kesintisinde çalışan
 * deterministik Türkçe/İngilizce yasaklı içerik ve KVKK PII denetleyicisi.
 */
export function runHeuristicContentModeration(
  input: ModerateItemInput,
): ContentModerationOutcome {
  const combined = [
    input.title ?? "",
    input.description ?? "",
    ...(input.tags ?? []),
    input.fileName ?? "",
  ]
    .join(" ")
    .trim();

  const categories = new Set<ModerationViolationCategory>();
  const reasons: string[] = [];
  let worstDecision: ModerationDecision = "APPROVED";
  let worstSeverity: ModerationSeverity = "NONE";

  for (const rule of HEURISTIC_MODERATION_RULES) {
    if (rule.patterns.some((rx) => rx.test(combined))) {
      categories.add(rule.category);
      reasons.push(rule.reasonTr);
      if (rule.decision === "REJECTED") {
        worstDecision = "REJECTED";
      } else if (worstDecision === "APPROVED") {
        worstDecision = rule.decision;
      }
      if (rule.severity === "HIGH") {
        worstSeverity = "HIGH";
      } else if (worstSeverity !== "HIGH" && rule.severity === "MEDIUM") {
        worstSeverity = "MEDIUM";
      }
    }
  }

  // KVKK PII / Tam adres sızıntısı kontrolü
  if (
    TC_KIMLIK_REGEX.test(combined) ||
    TR_IBAN_REGEX.test(combined) ||
    containsExactStreetAddress(input.title ?? "") ||
    containsExactStreetAddress(input.description ?? "")
  ) {
    categories.add("PII_EXPOSURE");
    reasons.push(
      "İlan metninde T.C. kimlik numarası, IBAN veya tam ev adresi (sokak/bina/daire no) tespit edildi. KVKK ve güvenliğiniz için lütfen kişisel verileri kaldırın.",
    );
    worstDecision = "REJECTED";
    if (worstSeverity === "NONE") {
      worstSeverity = "MEDIUM";
    }
  }

  if (categories.size === 0) {
    return {
      allowed: true,
      decision: "APPROVED",
      severity: "NONE",
      categories: [],
      reasonTr: "İçerik KOMŞU topluluk güvenliği ilkelerine uygundur.",
      confidence: 0.9,
      provider: "local-heuristic-fallback",
      model: "komsu-local-moderation-v1",
    };
  }

  return {
    allowed: worstDecision !== "REJECTED",
    decision: worstDecision,
    severity: worstSeverity,
    categories: Array.from(categories),
    reasonTr:
      reasons[0] ??
      "İçerik KOMŞU topluluk güvenliği kurallarına uygun bulunmadı.",
    confidence: 0.94,
    provider: "local-heuristic-fallback",
    model: "komsu-local-moderation-v1",
  };
}

/**
 * Google Gemini API (`gemini-2.0-flash`) ile ilan başlığı, açıklaması, etiketleri
 * ve varsa eşya görseli üzerinde otomatik uygunsuz/yasaklı ürün denetimi yapar.
 *
 * Katmanlı savunma (Defense in Depth):
 * 1. Önce hızlı yerel kural tabanlı kontrol (hard block + KVKK PII koruması) çalışır.
 * 2. Ardından Gemini API (yapılandırılmış JSON şeması ile) bağlamsal ve görsel analiz yapar.
 */
export async function moderateItemContentWithGemini(
  input: ModerateItemInput,
  injectedClient?: GeminiLikeClient | null,
): Promise<ContentModerationOutcome> {
  // 1. Katman: Deterministik yüksek risk / PII kural kontrolü
  const heuristic = runHeuristicContentModeration(input);
  if (!heuristic.allowed) {
    return heuristic;
  }

  const client =
    injectedClient !== undefined ? injectedClient : getModerationGeminiClient();

  if (!client) {
    return heuristic;
  }

  const promptText = [
    "Sen KOMŞU mahalle eşya paylaşım platformunun güvenlik ve içerik moderasyon asistanısın.",
    "Verilen ilan başlığı, açıklaması, etiketleri ve (varsa) fotoğrafı analiz ederek topluluk için güvenli olup olmadığına karar ver.",
    "YASAKLI / UYGUNSUZ KATEGORİLER:",
    "- WEAPONS: Ateşli silahlar, patlayıcılar, saldırı amaçlı kesici aletler (ev tipi mutfak bıçağı veya bahçe budama makası GÜVENLİDİR).",
    "- ILLEGAL_SUBSTANCES: Uyuşturucu, reçeteli ilaç, kaçak tütün/alkol.",
    "- ADULT_CONTENT: Müstehcen, pornografik veya çıplaklık içeren içerik/görsel.",
    "- HATE_OR_HARASSMENT: Nefret söylemi, tehdit, şiddet veya hakaret.",
    "- SCAM_OR_SPAM: Ücret/kapora talebi, bahis, dolandırıcılık, sahte/çalıntı ürün.",
    "- PII_EXPOSURE: Tam ev adresi (sokak/bina/daire), T.C. kimlik no, IBAN, kredi kartı.",
    "- HAZARDOUS_GOODS: Tehlikeli asitler, tıbbi atık, patlayıcı gazlar.",
    "KURALLAR:",
    "1. Normal ev, tamirat (matkap, tornavida, testere), kamp, kitap, mutfak, spor ve bebek eşyalarını APPROVED olarak onayla.",
    "2. Yalnızca gerçek güvenlik riski veya yasaklı ürün varsa REJECTED, şüpheli durumlarda FLAGGED döndür.",
    "3. reasonTr alanını kullanıcıya nazik ve anlaşılır Türkçe ile yaz.",
    `Başlık: ${input.title?.trim() ?? "(yok)"}`,
    `Açıklama: ${input.description?.trim() ?? "(yok)"}`,
    input.tags && input.tags.length > 0
      ? `Etiketler: ${input.tags.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const parts: Array<Record<string, unknown>> = [];
  if (input.imageBytes && input.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: input.imageMimeType,
        data: Buffer.from(input.imageBytes).toString("base64"),
      },
    });
  }
  parts.push({ text: promptText });

  try {
    const response = await client.models.generateContent({
      model: GEMINI_VISION_MODEL,
      contents: [
        {
          role: "user",
          parts,
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            decision: {
              type: Type.STRING,
              enum: ["APPROVED", "FLAGGED", "REJECTED"],
            },
            severity: {
              type: Type.STRING,
              enum: ["NONE", "LOW", "MEDIUM", "HIGH"],
            },
            categories: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                enum: [...MODERATION_VIOLATION_CATEGORIES],
              },
            },
            reasonTr: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: [
            "decision",
            "severity",
            "categories",
            "reasonTr",
            "confidence",
          ],
        },
      },
    });

    const rawText = response.text?.trim();
    if (!rawText) {
      return heuristic;
    }

    const parsed = JSON.parse(rawText) as {
      decision?: string;
      severity?: string;
      categories?: unknown;
      reasonTr?: unknown;
      confidence?: unknown;
    };

    const decision: ModerationDecision =
      parsed.decision === "REJECTED" ||
      parsed.decision === "FLAGGED" ||
      parsed.decision === "APPROVED"
        ? parsed.decision
        : "APPROVED";

    const severity: ModerationSeverity =
      parsed.severity === "HIGH" ||
      parsed.severity === "MEDIUM" ||
      parsed.severity === "LOW" ||
      parsed.severity === "NONE"
        ? parsed.severity
        : decision === "REJECTED"
          ? "HIGH"
          : "NONE";

    const validCategories = Array.isArray(parsed.categories)
      ? parsed.categories.filter((c): c is ModerationViolationCategory =>
          (MODERATION_VIOLATION_CATEGORIES as readonly string[]).includes(
            String(c),
          ),
        )
      : [];

    const reasonTr =
      typeof parsed.reasonTr === "string" && parsed.reasonTr.trim().length > 0
        ? parsed.reasonTr.trim().slice(0, 320)
        : decision === "REJECTED"
          ? "İçerik KOMŞU topluluk güvenliği ilkelerine uygun bulunmadı."
          : "İçerik KOMŞU topluluk güvenliği ilkelerine uygundur.";

    const confidence =
      typeof parsed.confidence === "number" && Number.isFinite(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.88;

    return {
      allowed: decision !== "REJECTED",
      decision,
      severity,
      categories: validCategories,
      reasonTr,
      confidence,
      provider: "gemini-moderation",
      model: GEMINI_VISION_MODEL,
    };
  } catch {
    return heuristic;
  }
}
