import type { CookieOptions } from "@supabase/ssr";

export const LOCAL_AUTH_COOKIE_NAME = "komsu-auth-session";
export const DEFAULT_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 gün

export interface SecureCookiePolicyContext {
  isProduction?: boolean;
  isHttps?: boolean;
}

/**
 * Faz 3 Güvenlik İlkesi:
 * Tüm kimlik doğrulama ve oturum çerezleri `HttpOnly: true`, `SameSite: "lax"`
 * ve HTTPS / production ortamında zorunlu `Secure: true` olarak sertleştirilir.
 * Böylece istemci tarafı JS (`document.cookie`) üzerinden XSS ile token çalınması önlenir.
 */
export function enforceSecureAuthCookieOptions(
  baseOptions: CookieOptions = {},
  context: SecureCookiePolicyContext = {},
): CookieOptions {
  const isProd = context.isProduction ?? process.env.NODE_ENV === "production";
  const shouldForceSecure = Boolean(isProd || context.isHttps);

  const isClearingCookie =
    baseOptions.maxAge === 0 ||
    (baseOptions.expires instanceof Date &&
      baseOptions.expires.getTime() <= Date.now());

  return {
    ...baseOptions,
    path: baseOptions.path ?? "/",
    httpOnly: true,
    secure: shouldForceSecure ? true : Boolean(baseOptions.secure ?? false),
    sameSite: baseOptions.sameSite === "strict" ? "strict" : ("lax" as const),
    maxAge: isClearingCookie
      ? 0
      : (baseOptions.maxAge ?? DEFAULT_SESSION_MAX_AGE_SECONDS),
  };
}
