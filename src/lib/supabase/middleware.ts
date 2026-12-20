import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { verifyLocalSessionToken } from "@/lib/auth/edge-token";
import { sanitizeNextRedirectPath } from "@/lib/validations/auth";
import {
  enforceSecureAuthCookieOptions,
  LOCAL_AUTH_COOKIE_NAME,
} from "./cookies";

const PROTECTED_PATH_PREFIXES = [
  "/profil",
  "/onboarding",
  "/ilan/ekle",
  "/talepler",
  "/mesajlar",
] as const;
const PROTECTED_DYNAMIC_PATTERNS = [/^\/ilan\/[^/]+\/duzenle(?:\/|$)/] as const;
const AUTH_GUEST_ONLY_PATHS = ["/giris", "/kayit"] as const;

function isConfiguredSupabaseEnv(
  url: string | undefined,
  anonKey: string | undefined,
): url is string {
  return Boolean(
    url &&
      anonKey &&
      !url.includes("your-project-id.supabase.co") &&
      !anonKey.includes("your-public-anon-key"),
  );
}

export function isProtectedPathname(pathname: string): boolean {
  if (
    PROTECTED_PATH_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return true;
  }
  return PROTECTED_DYNAMIC_PATTERNS.some((pattern) => pattern.test(pathname));
}

export function isGuestOnlyPathname(pathname: string): boolean {
  return AUTH_GUEST_ONLY_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export interface MiddlewareAuthResolution {
  userId: string | null;
  emailVerified: boolean;
  onboardingCompleted: boolean;
}

export async function updateSessionAndGuardRoutes(
  request: NextRequest,
): Promise<NextResponse> {
  let response = NextResponse.next({
    request,
  });

  const isHttps = request.nextUrl.protocol === "https:";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  let authState: MiddlewareAuthResolution = {
    userId: null,
    emailVerified: false,
    onboardingCompleted: false,
  };

  if (isConfiguredSupabaseEnv(supabaseUrl, supabaseAnonKey)) {
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey!, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }

          response = NextResponse.next({
            request,
          });

          for (const { name, value, options } of cookiesToSet) {
            const hardened = enforceSecureAuthCookieOptions(options, {
              isHttps,
            });
            response.cookies.set(name, value, hardened);
          }
        },
      },
    });

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      authState = {
        userId: user.id,
        emailVerified: Boolean(user.email_confirmed_at),
        onboardingCompleted: Boolean(
          user.user_metadata?.onboarding_completed === true,
        ),
      };
    }
  } else if (
    process.env.NODE_ENV !== "production" ||
    process.env.KOMSU_ENABLE_LOCAL_AUTH_FALLBACK === "true"
  ) {
    const localToken = request.cookies.get(LOCAL_AUTH_COOKIE_NAME)?.value;
    const verified = await verifyLocalSessionToken(localToken);
    if (verified) {
      authState = {
        userId: verified.sub,
        emailVerified: verified.emailVerified,
        onboardingCompleted: verified.onboardingCompleted,
      };
    }
  }

  const { pathname, search } = request.nextUrl;

  // Korumalı sayfalara anonim erişimi engelle -> /giris?next=...
  if (isProtectedPathname(pathname) && !authState.userId) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/giris";
    loginUrl.search = "";
    loginUrl.searchParams.set(
      "next",
      sanitizeNextRedirectPath(`${pathname}${search}`, "/profil"),
    );
    return NextResponse.redirect(loginUrl);
  }

  // Giriş yapmış kullanıcıyı /giris ve /kayit sayfalarından doğrudan profil/onboarding'e yönlendir
  if (isGuestOnlyPathname(pathname) && authState.userId) {
    const targetUrl = request.nextUrl.clone();
    const requestedNext = sanitizeNextRedirectPath(
      request.nextUrl.searchParams.get("next"),
      authState.onboardingCompleted ? "/profil" : "/onboarding",
    );
    targetUrl.pathname = requestedNext;
    targetUrl.search = "";
    return NextResponse.redirect(targetUrl);
  }

  return response;
}
