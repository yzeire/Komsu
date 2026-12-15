import { z } from "zod";
import {
  containsExactStreetAddress,
  MIN_PRIVACY_RADIUS_METERS,
} from "../security/location-privacy";
import { coordinatesInputSchema } from "./schemas";

export const CURRENT_KVKK_POLICY_VERSION = "2026.1";

/**
 * Open-Redirect güvenlik koruması:
 * Yalnızca uygulama içi güvenli göreli yolları (`/profil`, `/onboarding` vb.) kabul eder.
 */
export function sanitizeNextRedirectPath(
  rawNext: string | null | undefined,
  fallback = "/profil",
): string {
  if (!rawNext) {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("://")
  ) {
    return fallback;
  }

  return trimmed;
}

const noStreetAddressRefinement = (value: string | undefined) =>
  !value || !containsExactStreetAddress(value);

export const emailInputSchema = z
  .string({ required_error: "E-posta adresi zorunludur." })
  .trim()
  .toLowerCase()
  .min(1, "Lütfen e-posta adresinizi girin.")
  .max(255, "E-posta adresi en fazla 255 karakter olabilir.")
  .email("Lütfen geçerli bir e-posta adresi girin (ör. ad@ornek.com).");

export const loginPasswordSchema = z
  .string({ required_error: "Şifre alanı zorunludur." })
  .min(8, "Şifreniz en az 8 karakter olmalıdır.")
  .max(128, "Şifreniz en fazla 128 karakter olabilir.");

export const strongPasswordSchema = z
  .string({ required_error: "Şifre alanı zorunludur." })
  .min(8, "Şifreniz en az 8 karakter olmalıdır.")
  .max(128, "Şifreniz en fazla 128 karakter olabilir.")
  .refine((val) => /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(val), {
    message: "Şifreniz en az bir harf içermelidir.",
  })
  .refine((val) => /\d/.test(val), {
    message: "Şifreniz en az bir rakam içermelidir.",
  });

export const loginFormSchema = z.object({
  email: emailInputSchema,
  password: loginPasswordSchema,
  next: z.string().optional(),
});

export const signUpFormSchema = z.object({
  fullName: z
    .string({ required_error: "Ad soyad alanı zorunludur." })
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(120, "Ad soyad en fazla 120 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message: "Ad soyad alanında açık adres bilgisi bulunmamalıdır.",
    }),
  displayName: z
    .string({ required_error: "Komşulara görünecek ad zorunludur." })
    .trim()
    .min(2, "Görünen ad en az 2 karakter olmalıdır (ör. Ayşe Y.).")
    .max(60, "Görünen ad en fazla 60 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message: "Görünen ad alanında açık adres bilgisi bulunmamalıdır.",
    }),
  email: emailInputSchema,
  password: strongPasswordSchema,
  kvkkAccepted: z.literal(true, {
    errorMap: () => ({
      message:
        "Devam etmek için KVKK Aydınlatma Metni'ni okuduğunuzu onaylamalısınız.",
    }),
  }),
  explicitConsent: z.literal(true, {
    errorMap: () => ({
      message:
        "Yaklaşık mahalle eşleşmesi ve profil oluşturma için açık rıza onayı zorunludur.",
    }),
  }),
});

export const resendVerificationEmailSchema = z.object({
  email: emailInputSchema,
});

export const onboardingStep1Schema = z.object({
  fullName: z
    .string({ required_error: "Ad soyad alanı zorunludur." })
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(120, "Ad soyad en fazla 120 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message: "Ad soyad alanında açık adres bilgisi bulunmamalıdır.",
    }),
  displayName: z
    .string({ required_error: "Görünen ad zorunludur." })
    .trim()
    .min(2, "Görünen ad en az 2 karakter olmalıdır.")
    .max(60, "Görünen ad en fazla 60 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message: "Görünen ad alanında açık adres bilgisi bulunmamalıdır.",
    }),
  bio: z
    .string()
    .trim()
    .max(500, "Komşu tanıtım yazısı en fazla 500 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message:
        "Güvenliğiniz için tanıtım yazısında sokak, bina veya daire numarası paylaşmayın.",
    })
    .optional(),
});

export const onboardingStep2Schema = z.object({
  cityName: z
    .string({ required_error: "Şehir seçimi zorunludur." })
    .trim()
    .min(2, "Şehir adı en az 2 karakter olmalıdır.")
    .max(80, "Şehir adı en fazla 80 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message: "Yalnızca şehir adı girin, açık ev adresi yazmayın.",
    }),
  districtName: z
    .string({ required_error: "İlçe / semt bilgisi zorunludur." })
    .trim()
    .min(2, "İlçe adı en az 2 karakter olmalıdır.")
    .max(120, "İlçe adı en fazla 120 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message: "Yalnızca ilçe veya semt adı girin, açık ev adresi yazmayın.",
    }),
  neighborhoodName: z
    .string({ required_error: "Mahalle veya kampüs adı zorunludur." })
    .trim()
    .min(2, "Mahalle veya kampüs adı en az 2 karakter olmalıdır.")
    .max(120, "Mahalle adı en fazla 120 karakter olabilir.")
    .refine(noStreetAddressRefinement, {
      message:
        "Tam ev adresi yerine yalnızca mahalle veya kampüs adı yazın (sokak, bina, daire no girmeyin).",
    }),
  location: coordinatesInputSchema.default({
    lat: 40.9879,
    lng: 29.0268,
    radiusMeters: Math.max(500, MIN_PRIVACY_RADIUS_METERS),
  }),
});

export const completeOnboardingSchema = onboardingStep1Schema.merge(
  onboardingStep2Schema,
);

export const profileEditFormSchema = onboardingStep1Schema.merge(
  onboardingStep2Schema,
);

export const ACCOUNT_DELETE_CONFIRMATION_PHRASE = "HESABIMI SIL";

export const deleteAccountFormSchema = z.object({
  confirmationText: z
    .string({ required_error: "Onay ifadesi zorunludur." })
    .trim()
    .refine((val) => val === ACCOUNT_DELETE_CONFIRMATION_PHRASE, {
      message: `Onaylamak için kutuya büyük harflerle ${ACCOUNT_DELETE_CONFIRMATION_PHRASE} yazmalısınız.`,
    }),
  acknowledgeIrreversible: z.literal(true, {
    errorMap: () => ({
      message:
        "Hesabınızın ve ilişkili verilerinizin kalıcı olarak silineceğini onaylamalısınız.",
    }),
  }),
});

export type LoginFormInput = z.infer<typeof loginFormSchema>;
export type SignUpFormInput = z.infer<typeof signUpFormSchema>;
export type OnboardingStep1Input = z.infer<typeof onboardingStep1Schema>;
export type OnboardingStep2Input = z.infer<typeof onboardingStep2Schema>;
export type CompleteOnboardingInput = z.infer<typeof completeOnboardingSchema>;
export type ProfileEditFormInput = z.infer<typeof profileEditFormSchema>;
export type DeleteAccountFormInput = z.infer<typeof deleteAccountFormSchema>;
