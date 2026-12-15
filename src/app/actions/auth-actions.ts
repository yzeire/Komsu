"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { translateAuthErrorTr } from "@/lib/auth/error-messages";
import {
  createLocalUserAccount,
  findLocalUserByEmail,
  hashPasswordForLocalDev,
} from "@/lib/auth/local-dev-store";
import {
  clearAllAuthCookies,
  issueLocalSessionCookie,
} from "@/lib/auth/session";
import { publicEnv } from "@/lib/env";
import { ensureUserProfileProvisioned } from "@/lib/profile/profile-service";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import {
  canUseLocalDevFallback,
  createSupabaseServerClient,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import {
  CURRENT_KVKK_POLICY_VERSION,
  loginFormSchema,
  resendVerificationEmailSchema,
  sanitizeNextRedirectPath,
  signUpFormSchema,
  validateWithZod,
} from "@/lib/validations";

export interface AuthActionResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string[]>;
  redirectTo?: string;
  devVerificationUrl?: string;
}

export async function signInWithEmailPayload(input: {
  email: string;
  password: string;
  next?: string;
}): Promise<AuthActionResult> {
  const hdrs = await headers();
  const rate = await checkRateLimit("auth", extractClientIdentifier(hdrs));
  if (!rate.success) {
    return {
      ok: false,
      message: rate.message,
    };
  }

  const parsed = validateWithZod(loginFormSchema, input);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const safeNext = sanitizeNextRedirectPath(parsed.data.next, "/profil");

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return {
        ok: false,
        message: "Kimlik doğrulama servisine şu anda ulaşılamıyor.",
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error || !data.user || !data.user.email) {
      return {
        ok: false,
        message: translateAuthErrorTr(error ?? {}),
      };
    }

    const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
    const onboardingCompleted = Boolean(meta.onboarding_completed === true);

    await ensureUserProfileProvisioned({
      id: data.user.id,
      email: data.user.email,
      fullName:
        typeof meta.full_name === "string"
          ? meta.full_name
          : (data.user.email.split("@")[0] ?? "Komşu"),
      displayName:
        typeof meta.display_name === "string"
          ? meta.display_name
          : (data.user.email.split("@")[0] ?? "Komşu"),
      avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
      emailVerified: Boolean(data.user.email_confirmed_at),
      onboardingCompleted,
      kvkkAccepted: Boolean(meta.kvkk_accepted === true),
      explicitConsent: Boolean(meta.explicit_consent === true),
      authMode: "supabase",
    });

    return {
      ok: true,
      message: "Tekrar hoş geldiniz! Yönlendiriliyorsunuz...",
      redirectTo: onboardingCompleted ? safeNext : "/onboarding",
    };
  }

  if (!canUseLocalDevFallback()) {
    return {
      ok: false,
      message: "Kimlik doğrulama yapılandırması eksik.",
    };
  }

  const localUser = findLocalUserByEmail(parsed.data.email);
  const expectedHash = hashPasswordForLocalDev(parsed.data.password);

  if (!localUser || localUser.passwordHash !== expectedHash) {
    return {
      ok: false,
      message:
        "E-posta adresi veya şifre hatalı. Bilgilerinizi kontrol edip tekrar deneyin.",
    };
  }

  if (!localUser.emailVerifiedAt) {
    return {
      ok: false,
      message:
        "E-posta adresiniz henüz doğrulanmamış. Lütfen e-posta doğrulama bağlantısını onaylayın.",
      redirectTo: `/eposta-dogrulama?email=${encodeURIComponent(localUser.email)}`,
    };
  }

  const onboardingCompleted = Boolean(localUser.onboardingCompletedAt);
  await issueLocalSessionCookie({
    userId: localUser.id,
    email: localUser.email,
    emailVerified: true,
    onboardingCompleted,
  });

  return {
    ok: true,
    message: "Giriş başarılı! Yönlendiriliyorsunuz...",
    redirectTo: onboardingCompleted ? safeNext : "/onboarding",
  };
}

export async function signUpWithEmailPayload(input: {
  fullName: string;
  displayName: string;
  email: string;
  password: string;
  kvkkAccepted: boolean;
  explicitConsent: boolean;
}): Promise<AuthActionResult> {
  const hdrs = await headers();
  const rate = await checkRateLimit("auth", extractClientIdentifier(hdrs));
  if (!rate.success) {
    return {
      ok: false,
      message: rate.message,
    };
  }

  const parsed = validateWithZod(signUpFormSchema, input);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const callbackUrl = `${publicEnv.NEXT_PUBLIC_APP_URL}/api/auth/callback?next=/onboarding`;

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return {
        ok: false,
        message: "Kayıt servisine şu anda ulaşılamıyor.",
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: callbackUrl,
        data: {
          full_name: parsed.data.fullName,
          display_name: parsed.data.displayName,
          kvkk_accepted: true,
          explicit_consent: true,
          kvkk_policy_version: CURRENT_KVKK_POLICY_VERSION,
          onboarding_completed: false,
        },
      },
    });

    if (error) {
      return {
        ok: false,
        message: translateAuthErrorTr(error),
      };
    }

    if (data.user && data.session) {
      await ensureUserProfileProvisioned({
        id: data.user.id,
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        displayName: parsed.data.displayName,
        avatarUrl: null,
        emailVerified: Boolean(data.user.email_confirmed_at),
        onboardingCompleted: false,
        kvkkAccepted: true,
        explicitConsent: true,
        authMode: "supabase",
      });

      return {
        ok: true,
        message: "Hesabınız oluşturuldu! Mahalle kurulumuna geçiliyor...",
        redirectTo: "/onboarding",
      };
    }

    return {
      ok: true,
      message:
        "Kayıt tamamlandı! Lütfen e-posta adresinize gönderilen doğrulama bağlantısına tıklayın.",
      redirectTo: `/eposta-dogrulama?email=${encodeURIComponent(parsed.data.email)}`,
    };
  }

  if (!canUseLocalDevFallback()) {
    return {
      ok: false,
      message: "Kayıt servisi yapılandırması eksik.",
    };
  }

  try {
    const { user, verificationToken } = createLocalUserAccount({
      email: parsed.data.email,
      password: parsed.data.password,
      fullName: parsed.data.fullName,
      displayName: parsed.data.displayName,
      kvkkAccepted: parsed.data.kvkkAccepted,
      explicitConsent: parsed.data.explicitConsent,
    });

    const devVerifyPath = `/api/auth/callback?local_verify_token=${encodeURIComponent(verificationToken)}&next=/onboarding`;

    return {
      ok: true,
      message:
        "Hesabınız oluşturuldu! Devam etmek için e-posta adresinizi doğrulayın.",
      redirectTo: `/eposta-dogrulama?email=${encodeURIComponent(user.email)}&dev_token=${encodeURIComponent(verificationToken)}`,
      devVerificationUrl: devVerifyPath,
    };
  } catch (err) {
    return {
      ok: false,
      message: translateAuthErrorTr(err as { message?: string; code?: string }),
    };
  }
}

export async function resendVerificationEmailPayload(input: {
  email: string;
}): Promise<AuthActionResult> {
  const hdrs = await headers();
  const rate = await checkRateLimit("auth", extractClientIdentifier(hdrs));
  if (!rate.success) {
    return {
      ok: false,
      message: rate.message,
    };
  }

  const parsed = validateWithZod(resendVerificationEmailSchema, input);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return {
        ok: false,
        message: "E-posta doğrulama servisine şu anda ulaşılamıyor.",
      };
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: parsed.data.email,
      options: {
        emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/api/auth/callback?next=/onboarding`,
      },
    });

    if (error) {
      return {
        ok: false,
        message: translateAuthErrorTr(error),
      };
    }
  }

  return {
    ok: true,
    message:
      "Doğrulama e-postası tekrar gönderildi. Lütfen gelen kutunuzu ve gereksiz (spam) klasörünü kontrol edin.",
  };
}

export async function startGoogleOAuthAction(
  formData: FormData,
): Promise<void> {
  const hdrs = await headers();
  const rate = await checkRateLimit("auth", extractClientIdentifier(hdrs));
  const rawNext = formData.get("next");
  const safeNext = sanitizeNextRedirectPath(
    typeof rawNext === "string" ? rawNext : null,
    "/profil",
  );

  if (!rate.success) {
    redirect(`/giris?error=${encodeURIComponent(rate.message)}`);
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      redirect(
        `/giris?error=${encodeURIComponent("Google kimlik doğrulama başlatılamadı.")}`,
      );
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/api/auth/callback?next=${encodeURIComponent(safeNext)}`,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
      },
    });

    if (error || !data.url) {
      redirect(
        `/giris?error=${encodeURIComponent(translateAuthErrorTr(error ?? {}))}`,
      );
    }

    redirect(data.url);
  }

  if (canUseLocalDevFallback()) {
    redirect(
      `/api/auth/callback?local_oauth=google&next=${encodeURIComponent(safeNext)}`,
    );
  }

  redirect(
    `/giris?error=${encodeURIComponent("Google ile giriş şu anda yapılandırılmamış.")}`,
  );
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }

  await clearAllAuthCookies();
  redirect("/giris?cikis=1");
}
