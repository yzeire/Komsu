"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  clearAllAuthCookies,
  getCurrentSessionUser,
  issueLocalSessionCookie,
} from "@/lib/auth/session";
import {
  permanentlyDeleteUserAccount,
  saveOnboardingOrProfileUpdate,
} from "@/lib/profile/profile-service";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import {
  completeOnboardingSchema,
  deleteAccountFormSchema,
  profileEditFormSchema,
  validateWithZod,
} from "@/lib/validations";

export interface ProfileMutationResult {
  ok: boolean;
  message: string;
  fieldErrors?: Record<string, string[]>;
  redirectTo?: string;
}

export async function completeOnboardingAction(
  rawInput: unknown,
): Promise<ProfileMutationResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Oturum süreniz dolmuş. Lütfen tekrar giriş yapın.",
      redirectTo: "/giris?next=/onboarding",
    };
  }

  const hdrs = await headers();
  const rate = await checkRateLimit(
    "mutation",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rate.success) {
    return {
      ok: false,
      message: rate.message,
    };
  }

  const parsed = validateWithZod(completeOnboardingSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  try {
    await saveOnboardingOrProfileUpdate({
      userId: sessionUser.id,
      emailVerified: sessionUser.emailVerified,
      input: parsed.data,
      markOnboardingCompleted: true,
    });

    if (sessionUser.authMode === "local-fallback") {
      await issueLocalSessionCookie({
        userId: sessionUser.id,
        email: sessionUser.email,
        emailVerified: sessionUser.emailVerified,
        onboardingCompleted: true,
      });
    }

    revalidatePath("/profil");
    revalidatePath(`/komsu/${sessionUser.id}`);

    return {
      ok: true,
      message:
        "Komşu profiliniz ve ~500m gizlilik korumalı mahalleniz kaydedildi!",
      redirectTo: "/profil",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Profil kaydedilirken beklenmeyen bir hata oluştu.",
    };
  }
}

export async function updateProfileAction(
  rawInput: unknown,
): Promise<ProfileMutationResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Profil güncellemek için giriş yapmalısınız.",
      redirectTo: "/giris?next=/profil/duzenle",
    };
  }

  const hdrs = await headers();
  const rate = await checkRateLimit(
    "mutation",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rate.success) {
    return {
      ok: false,
      message: rate.message,
    };
  }

  const parsed = validateWithZod(profileEditFormSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  try {
    await saveOnboardingOrProfileUpdate({
      userId: sessionUser.id,
      emailVerified: sessionUser.emailVerified,
      input: parsed.data,
      markOnboardingCompleted: true,
    });

    if (sessionUser.authMode === "local-fallback") {
      await issueLocalSessionCookie({
        userId: sessionUser.id,
        email: sessionUser.email,
        emailVerified: sessionUser.emailVerified,
        onboardingCompleted: true,
      });
    }

    revalidatePath("/profil");
    revalidatePath("/profil/duzenle");
    revalidatePath(`/komsu/${sessionUser.id}`);

    return {
      ok: true,
      message: "Profil ve mahalle tercihleriniz güvenle güncellendi.",
      redirectTo: "/profil",
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? err.message
          : "Profil güncellenirken bir sorun oluştu.",
    };
  }
}

export async function deleteOwnAccountAction(
  rawInput: unknown,
): Promise<ProfileMutationResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Bu işlem için aktif bir oturum gereklidir.",
      redirectTo: "/giris",
    };
  }

  const hdrs = await headers();
  const rate = await checkRateLimit(
    "auth",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rate.success) {
    return {
      ok: false,
      message: rate.message,
    };
  }

  const parsed = validateWithZod(deleteAccountFormSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  await permanentlyDeleteUserAccount(sessionUser.id);
  await clearAllAuthCookies();

  return {
    ok: true,
    message:
      "Hesabınız ve ilişkili tüm kişisel verileriniz KVKK kapsamında kalıcı olarak silindi.",
    redirectTo: "/giris?hesapSilindi=1",
  };
}
