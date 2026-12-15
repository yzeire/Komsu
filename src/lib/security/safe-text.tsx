/**
 * KOMŞU Güvenli Kullanıcı Metni Kaçışı ve Temizleme Yardımcıları
 * (.cursor/rules/01-security.mdc #6 & faz-4.md Güvenlik İlkesi)
 *
 * Kullanıcı kaynaklı metinlerde (eşya başlığı, açıklama, yorum, profil tanıtımı)
 * XSS vektörlerini, görünmez BiDi yön değiştirme karakterlerini ve kontrol
 * karakterlerini temizler; HTML bağlamları için deterministik kaçış sağlar.
 */

const HTML_ENTITY_MAP: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#x27;",
  "`": "&#x60;",
};

const HTML_ESCAPE_REGEX = /[&<>"'`]/g;

// Görünmez BiDi yön aldatma (Trojan Source / metin sahteciliği) ve ASCII kontrol karakterleri
const UNSAFE_CONTROL_AND_BIDI_REGEX =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Ham metin içerisindeki tüm HTML özel karakterlerini (`&`, `<`, `>`, `"`, `'`, `` ` ``)
 * güvenli HTML varlıklarına (entity) dönüştürür.
 */
export function escapeHtmlEntities(rawText: string): string {
  if (!rawText) {
    return "";
  }
  return rawText.replace(
    HTML_ESCAPE_REGEX,
    (char) => HTML_ENTITY_MAP[char] ?? char,
  );
}

export interface SanitizePlainTextOptions {
  maxLength?: number;
  allowNewlines?: boolean;
}

/**
 * Kullanıcı girdisini güvenli düz metne dönüştürür:
 * - Görünmez kontrol ve BiDi sahtecilik karakterlerini temizler
 * - İsteğe bağlı satır sonlarını normalize eder ve uzunluk sınırı uygular
 */
export function sanitizeUserPlainText(
  input: string | null | undefined,
  options: SanitizePlainTextOptions = {},
): string {
  if (!input) {
    return "";
  }

  const allowNewlines = options.allowNewlines ?? true;
  let cleaned = input
    .replace(/\r\n?/g, "\n")
    .replace(UNSAFE_CONTROL_AND_BIDI_REGEX, "");

  if (allowNewlines) {
    cleaned = cleaned
      .split("\n")
      .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } else {
    cleaned = cleaned.replace(/\s+/g, " ").trim();
  }

  if (
    typeof options.maxLength === "number" &&
    options.maxLength > 1 &&
    cleaned.length > options.maxLength
  ) {
    return `${cleaned.slice(0, options.maxLength - 1).trimEnd()}…`;
  }

  return cleaned;
}

/**
 * Metni önce kontrol/BiDi karakterlerinden arındırır, ardından HTML entity kaçışı uygular.
 * Meta etiketleri, JSON gömüleri veya düz metin şablonları için güvenlidir.
 */
export function formatEscapedUserText(
  input: string | null | undefined,
  options: SanitizePlainTextOptions = {},
): string {
  return escapeHtmlEntities(sanitizeUserPlainText(input, options));
}
