import {
  sanitizeUserPlainText,
  type SanitizePlainTextOptions,
} from "@/lib/security/safe-text";

export interface SafeUserTextProps extends SanitizePlainTextOptions {
  text: string | null | undefined;
  as?: "span" | "p" | "div";
  className?: string;
}

/**
 * Kullanıcı kaynaklı metinleri (eşya açıklaması, komşu tanıtımı, yorum)
 * hiçbir zaman `dangerouslySetInnerHTML` kullanmadan, kontrol/BiDi karakterlerinden
 * arındırılmış ve React tarafından otomatik HTML-escaped metin düğümü olarak render eder.
 */
export function SafeUserText({
  text,
  as: Tag = "span",
  maxLength,
  allowNewlines = true,
  className,
}: SafeUserTextProps) {
  const safeContent = sanitizeUserPlainText(text, {
    maxLength,
    allowNewlines,
  });

  return <Tag className={className}>{safeContent}</Tag>;
}
