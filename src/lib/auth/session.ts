import "server-only";
import { cookies } from "next/headers";
import {
  signLocalSessionToken,
  verifyLocalSessionToken,
} from "@/lib/auth/edge-token";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import {
  DEFAULT_SESSION_MAX_AGE_SECONDS,
  enforceSecureAuthCookieOptions,
  LOCAL_AUTH_COOKIE_NAME,
} from "@/lib/supabase/cookies";
import {
  canUseLocalDevFallback,
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";

export interface AuthenticatedSessionUser {
  id: string;
  email: string;
  fullName: string;
  displayName: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  kvkkAccepted: boolean;
  explicitConsent: boolean;
  authMode: "supabase" | "local-fallback";
}

/**
 * Server Components, Server Actions ve Route Handlers için
 * ekstra istemci isteği yapmadan doğrulanmış oturumu döndürür.
 */
export async function getCurrentSessionUser(): Promise<AuthenticatedSessionUser | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return null;
    }

    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user || !user.email) {
      return null;
    }

    const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
    const fullName =
      typeof meta.full_name === "string" && meta.full_name.trim()
        ? meta.full_name.trim()
        : typeof meta.name === "string" && meta.name.trim()
          ? meta.name.trim()
          : (user.email.split("@")[0] ?? "Komşu");

    const displayName =
      typeof meta.display_name === "string" && meta.display_name.trim()
        ? meta.display_name.trim()
        : fullName.slice(0, 60);

    return {
      id: user.id,
      email: user.email,
      fullName,
      displayName,
      avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
      emailVerified: Boolean(user.email_confirmed_at),
      onboardingCompleted: Boolean(meta.onboarding_completed === true),
      kvkkAccepted: Boolean(meta.kvkk_accepted === true),
      explicitConsent: Boolean(meta.explicit_consent === true),
      authMode: "supabase",
    };
  }

  // Build sırasında oturuma bağlı sayfaların yanlışlıkla statik prerender
  // edilmemesi için çerez okumasını her zaman istek bağlamına bağla.
  const cookieStore = await cookies();

  if (!canUseLocalDevFallback()) {
    return null;
  }

  const rawToken = cookieStore.get(LOCAL_AUTH_COOKIE_NAME)?.value;
  const payload = await verifyLocalSessionToken(rawToken);
  if (!payload) {
    return null;
  }

  const localUser = getLocalDevState().users.get(payload.sub);
  if (!localUser) {
    return null;
  }

  return {
    id: localUser.id,
    email: localUser.email,
    fullName: localUser.fullName,
    displayName: localUser.displayName,
    avatarUrl: localUser.avatarUrl,
    emailVerified: Boolean(localUser.emailVerifiedAt),
    onboardingCompleted: Boolean(localUser.onboardingCompletedAt),
    kvkkAccepted: Boolean(localUser.kvkkAcceptedAt),
    explicitConsent: Boolean(localUser.explicitConsentAt),
    authMode: "local-fallback",
  };
}

export async function issueLocalSessionCookie(params: {
  userId: string;
  email: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
}): Promise<void> {
  const token = await signLocalSessionToken({
    sub: params.userId,
    email: params.email,
    emailVerified: params.emailVerified,
    onboardingCompleted: params.onboardingCompleted,
    exp: Math.floor(Date.now() / 1000) + DEFAULT_SESSION_MAX_AGE_SECONDS,
  });

  const cookieStore = await cookies();
  cookieStore.set(
    LOCAL_AUTH_COOKIE_NAME,
    token,
    enforceSecureAuthCookieOptions({
      maxAge: DEFAULT_SESSION_MAX_AGE_SECONDS,
    }),
  );
}

export async function clearAllAuthCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(
    LOCAL_AUTH_COOKIE_NAME,
    "",
    enforceSecureAuthCookieOptions({ maxAge: 0 }),
  );

  for (const existing of cookieStore.getAll()) {
    if (existing.name.startsWith("sb-")) {
      cookieStore.set(
        existing.name,
        "",
        enforceSecureAuthCookieOptions({ maxAge: 0 }),
      );
    }
  }
}
