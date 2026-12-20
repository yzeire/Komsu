import "server-only";
import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

export type OneTimeCodePhase = "handover" | "return";

const CODE_HASH_VERSION = "v1";
const SIX_DIGIT_REGEX = /^\d{6}$/;

function getCodeSigningSecret(): string {
  return (
    process.env.KOMSU_HANDOVER_CODE_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "komsu-local-dev-handover-secret-v1"
  );
}

/**
 * Kriptografik olarak güvenli tek kullanımlık 6 haneli sayısal teslim/iade kodu üretir.
 * Örnek: "482915" (100000 - 999999 arası).
 */
export function generateSixDigitCode(): string {
  return String(randomInt(100000, 1000000));
}

/**
 * 6 haneli kodu talep kimliği, faz ("handover" | "return") ve rastgele salt ile
 * HMAC-SHA256 özetine dönüştürür. Veritabanında düz metin kod asla saklanmaz.
 *
 * Çıktı formatı: v1:<phase>:<16-byte-hex-salt>:<64-char-hmac-hex> (<= 112 karakter, VarChar(128) uyumlu)
 */
export function hashOneTimeCode(
  requestId: string,
  phase: OneTimeCodePhase,
  code: string,
): string {
  if (!SIX_DIGIT_REGEX.test(code)) {
    throw new Error("Teslim kodu tam olarak 6 haneli rakamlardan oluşmalıdır.");
  }

  const salt = randomBytes(16).toString("hex");
  const digest = createHmac("sha256", getCodeSigningSecret())
    .update(`${CODE_HASH_VERSION}:${phase}:${requestId}:${salt}:${code}`)
    .digest("hex");

  return `${CODE_HASH_VERSION}:${phase}:${salt}:${digest}`;
}

/**
 * Gönderilen 6 haneli kodu timing-safe karşılaştırma ile doğrular.
 * Faz uyuşmazlığı ("handover" kodu "return" aşamasında kullanılamaz) otomatik reddedilir.
 */
export function verifyOneTimeCode(
  requestId: string,
  expectedPhase: OneTimeCodePhase,
  candidateCode: string,
  storedHash: string | null | undefined,
): boolean {
  if (!storedHash || !SIX_DIGIT_REGEX.test(candidateCode)) {
    return false;
  }

  const parts = storedHash.split(":");
  if (parts.length !== 4) {
    return false;
  }

  const version = parts[0];
  const phase = parts[1];
  const salt = parts[2];
  const expectedDigestHex = parts[3];
  if (
    version !== CODE_HASH_VERSION ||
    phase !== expectedPhase ||
    !salt ||
    !expectedDigestHex ||
    !/^[a-f0-9]{64}$/i.test(expectedDigestHex)
  ) {
    return false;
  }

  const computedDigestHex = createHmac("sha256", getCodeSigningSecret())
    .update(`${version}:${phase}:${requestId}:${salt}:${candidateCode}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedDigestHex, "hex");
  const computedBuf = Buffer.from(computedDigestHex, "hex");

  if (expectedBuf.length !== computedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, computedBuf);
}

/**
 * Veritabanındaki hash'in hangi aşama için aktif olduğunu döner (kodu açığa çıkarmadan).
 */
export function getActiveCodePhase(
  storedHash: string | null | undefined,
): OneTimeCodePhase | null {
  if (!storedHash) {
    return null;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 4 || parts[0] !== CODE_HASH_VERSION) {
    return null;
  }
  if (parts[1] === "handover" || parts[1] === "return") {
    return parts[1];
  }
  return null;
}
