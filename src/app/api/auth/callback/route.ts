import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { translateAuthErrorTr } from "@/lib/auth/error-messages";
import {
  createLocalUserAccount,
  findLocalUserByEmail,
  verifyLocalUserEmailByToken,
} from "@/lib/auth/local-dev-store";
import { issueLocalSessionCookie } from "@/lib/auth/session";
import { ensureUserProfileProvisioned } from "@/lib/profile/profile-service";
import {
  canUseLocalDevFallback,
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import { sanitizeNextRedirectPath } from "@/lib/validations/auth";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const localVerifyToken = searchParams.get("local_verify_token");
  const localOAuth = searchParams.get("local_oauth");
  const safeNext = sanitizeNextRedirectPath(
    searchParams.get("next"),
    "/profil",
  );

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.redirect(
        `${origin}/giris?error=${encodeURIComponent("Kimlik doğrulama servisine bağlanılamadı.")}`,
      );
    }

    if (code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.user || !data.user.email) {
        return NextResponse.redirect(
          `${origin}/giris?error=${encodeURIComponent(translateAuthErrorTr(error ?? {}))}`,
        );
      }

      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      const onboardingCompleted = Boolean(meta.onboarding_completed === true);
      const fullName =
        typeof meta.full_name === "string" && meta.full_name.trim()
          ? meta.full_name.trim()
          : typeof meta.name === "string" && meta.name.trim()
            ? meta.name.trim()
            : (data.user.email.split("@")[0] ?? "Komşu");

      await ensureUserProfileProvisioned({
        id: data.user.id,
        email: data.user.email,
        fullName,
        displayName:
          typeof meta.display_name === "string" && meta.display_name.trim()
            ? meta.display_name.trim()
            : fullName.slice(0, 60),
        avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
        emailVerified: Boolean(data.user.email_confirmed_at),
        onboardingCompleted,
        kvkkAccepted: true,
        explicitConsent: true,
        authMode: "supabase",
      });

      const target = onboardingCompleted ? safeNext : "/onboarding";
      return NextResponse.redirect(`${origin}${target}`);
    }

    if (tokenHash && type) {
      const { data, error } = await supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      });

      if (error || !data.user || !data.user.email) {
        return NextResponse.redirect(
          `${origin}/giris?error=${encodeURIComponent(translateAuthErrorTr(error ?? {}))}`,
        );
      }

      const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
      const onboardingCompleted = Boolean(meta.onboarding_completed === true);
      const fullName =
        typeof meta.full_name === "string"
          ? meta.full_name
          : (data.user.email.split("@")[0] ?? "Komşu");

      await ensureUserProfileProvisioned({
        id: data.user.id,
        email: data.user.email,
        fullName,
        displayName:
          typeof meta.display_name === "string"
            ? meta.display_name
            : fullName.slice(0, 60),
        avatarUrl: null,
        emailVerified: true,
        onboardingCompleted,
        kvkkAccepted: Boolean(meta.kvkk_accepted === true),
        explicitConsent: Boolean(meta.explicit_consent === true),
        authMode: "supabase",
      });

      const target = onboardingCompleted ? safeNext : "/onboarding";
      return NextResponse.redirect(`${origin}${target}`);
    }
  }

  // Geliştirme ve test ortamı doğrulama / OAuth geri dönüş desteği
  if (canUseLocalDevFallback()) {
    if (localVerifyToken) {
      const verifiedUser = verifyLocalUserEmailByToken(localVerifyToken);
      if (!verifiedUser) {
        return NextResponse.redirect(
          `${origin}/giris?error=${encodeURIComponent("Doğrulama bağlantısı geçersiz veya daha önce kullanılmış.")}`,
        );
      }

      await issueLocalSessionCookie({
        userId: verifiedUser.id,
        email: verifiedUser.email,
        emailVerified: true,
        onboardingCompleted: Boolean(verifiedUser.onboardingCompletedAt),
      });

      const target = verifiedUser.onboardingCompletedAt
        ? safeNext
        : "/onboarding";
      return NextResponse.redirect(`${origin}${target}`);
    }

    if (localOAuth === "google") {
      const googleEmail = "google.komsu@komsu.local";
      let user = findLocalUserByEmail(googleEmail);
      if (!user) {
        user = createLocalUserAccount({
          email: googleEmail,
          password: "GoogleOAuthLocal2026!",
          fullName: "Deniz Arslan",
          displayName: "Deniz A.",
          kvkkAccepted: true,
          explicitConsent: true,
          autoVerifyEmail: true,
        }).user;
      }

      await issueLocalSessionCookie({
        userId: user.id,
        email: user.email,
        emailVerified: true,
        onboardingCompleted: Boolean(user.onboardingCompletedAt),
      });

      const target = user.onboardingCompletedAt ? safeNext : "/onboarding";
      return NextResponse.redirect(`${origin}${target}`);
    }
  }

  return NextResponse.redirect(
    `${origin}/giris?error=${encodeURIComponent("Geçersiz veya eksik doğrulama bağlantısı.")}`,
  );
}
