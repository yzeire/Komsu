import { sanitizeUserPlainText } from "@/lib/security/safe-text";

const SCRIPT_OR_STYLE_BLOCK_REGEX =
  /<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const HTML_TAG_REGEX = /<\/?[a-z][^>]*>/gi;
const DANGEROUS_PROTOCOL_REGEX = /\b(?:javascript|vbscript|data)\s*:/gi;
const INLINE_EVENT_HANDLER_REGEX = /\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const MAX_CHAT_MESSAGE_LENGTH = 2000;

export interface SanitizedMessageResult {
  cleanContent: string;
  wasModified: boolean;
  isEmptyAfterSanitize: boolean;
}

/**
 * Sohbet mesajı içeriğini XSS, HTML enjeksiyonu, tehlikeli protokoller
 * ve görünmez BiDi/kontrol karakterlerinden arındırır.
 */
export function sanitizeChatMessageContent(
  rawInput: string,
): SanitizedMessageResult {
  const original = rawInput ?? "";

  let cleaned = original
    .replace(SCRIPT_OR_STYLE_BLOCK_REGEX, " ")
    .replace(HTML_TAG_REGEX, " ")
    .replace(DANGEROUS_PROTOCOL_REGEX, "")
    .replace(INLINE_EVENT_HANDLER_REGEX, "");

  cleaned = sanitizeUserPlainText(cleaned, {
    allowNewlines: true,
    maxLength: MAX_CHAT_MESSAGE_LENGTH,
  });

  return {
    cleanContent: cleaned,
    wasModified: cleaned !== original.trim(),
    isEmptyAfterSanitize: cleaned.length === 0,
  };
}

/**
 * Aynı içeriğin kısa süre içinde üst üste spam olarak gönderilmesini engeller.
 */
export function isDuplicateSpamMessage(params: {
  lastMessageContent: string | null;
  lastMessageCreatedAt: Date | null;
  nextContent: string;
  now?: Date;
  windowMs?: number;
}): boolean {
  const {
    lastMessageContent,
    lastMessageCreatedAt,
    nextContent,
    now = new Date(),
    windowMs = 3_000,
  } = params;

  if (!lastMessageContent || !lastMessageCreatedAt) {
    return false;
  }

  const elapsed = now.getTime() - lastMessageCreatedAt.getTime();
  if (elapsed < 0 || elapsed > windowMs) {
    return false;
  }

  return (
    lastMessageContent.trim().toLowerCase() === nextContent.trim().toLowerCase()
  );
}
