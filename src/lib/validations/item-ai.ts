import { z } from "zod";
import {
  containsExactStreetAddress,
  MIN_PRIVACY_RADIUS_METERS,
} from "@/lib/security/location-privacy";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ITEM_SHARING_TYPES,
  MAX_IMAGE_SIZE_BYTES,
} from "./enums";
import { coordinatesInputSchema, uuidSchema } from "./schemas";

export const EMBEDDING_DIMENSIONS = 768;

export const aiTagSchema = z
  .string()
  .trim()
  .min(2, "Etiket en az 2 karakter olmalıdır.")
  .max(32, "Etiket en fazla 32 karakter olabilir.")
  .transform((val) =>
    val
      .toLocaleLowerCase("tr-TR")
      .replace(/^#+/, "")
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9çğıöşü-]/g, "")
      .slice(0, 32),
  )
  .refine((val) => val.length >= 2, {
    message: "Geçerli bir etiket girin.",
  });

export const aiVisionSuggestionSchema = z.object({
  title: z
    .string({ required_error: "Önerilen başlık zorunludur." })
    .trim()
    .min(3, "Başlık en az 3 karakter olmalıdır.")
    .max(140, "Başlık en fazla 140 karakter olabilir."),
  category: z.enum(ITEM_CATEGORIES, {
    errorMap: () => ({ message: "Geçerli bir kategori üretilmelidir." }),
  }),
  description: z
    .string({ required_error: "Önerilen açıklama zorunludur." })
    .trim()
    .min(10, "Açıklama en az 10 karakter olmalıdır.")
    .max(1200, "Açıklama en fazla 1200 karakter olabilir."),
  condition: z.enum(ITEM_CONDITIONS).default("GOOD"),
  tags: z
    .array(aiTagSchema)
    .min(1, "En az 1 etiket üretilmelidir.")
    .max(8, "En fazla 8 etiket üretilebilir.")
    .transform((list) => Array.from(new Set(list)).slice(0, 8)),
  altText: z
    .string()
    .trim()
    .min(3, "Görsel açıklaması en az 3 karakter olmalıdır.")
    .max(200, "Görsel açıklaması en fazla 200 karakter olabilir."),
  confidence: z
    .number()
    .min(0, "Güven skoru 0 ile 1 arasında olmalıdır.")
    .max(1, "Güven skoru 0 ile 1 arasında olmalıdır."),
});

export type AiVisionSuggestion = z.infer<typeof aiVisionSuggestionSchema>;

export const uploadedItemImageInputSchema = z.object({
  storagePath: z
    .string({ required_error: "Görsel depolama yolu zorunludur." })
    .trim()
    .min(8, "Geçerli bir görsel depolama yolu gönderilmelidir.")
    .max(512, "Görsel depolama yolu çok uzun."),
  publicUrl: z
    .string({ required_error: "Görsel bağlantısı zorunludur." })
    .trim()
    .min(10, "Geçerli bir görsel bağlantısı gönderilmelidir.")
    .refine(
      (url) =>
        url.startsWith("https://") ||
        url.startsWith("http://localhost") ||
        url.startsWith("data:image/"),
      {
        message: "Güvenli olmayan görsel bağlantısı reddedildi.",
      },
    ),
  altText: z
    .string({ required_error: "Görsel açıklaması zorunludur." })
    .trim()
    .min(
      3,
      "Erişilebilirlik için görsel açıklaması en az 3 karakter olmalıdır.",
    )
    .max(200, "Görsel açıklaması en fazla 200 karakter olabilir."),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_IMAGE_SIZE_BYTES, "Görsel boyutu en fazla 5 MB olabilir."),
  width: z.number().int().positive().max(16384).nullable().optional(),
  height: z.number().int().positive().max(16384).nullable().optional(),
});

export type UploadedItemImageInput = z.infer<
  typeof uploadedItemImageInputSchema
>;

export const itemWizardStep1Schema = z.object({
  title: z
    .string({ required_error: "Eşya başlığı zorunludur." })
    .trim()
    .min(3, "Eşya başlığı en az 3 karakter olmalıdır.")
    .max(140, "Eşya başlığı en fazla 140 karakter olabilir.")
    .refine((val) => !containsExactStreetAddress(val), {
      message:
        "Güvenliğiniz için başlıkta sokak, apartman veya kapı numarası belirtmeyin.",
    }),
  category: z.enum(ITEM_CATEGORIES, {
    errorMap: () => ({ message: "Lütfen bir eşya kategorisi seçin." }),
  }),
  condition: z.enum(ITEM_CONDITIONS, {
    errorMap: () => ({ message: "Lütfen eşyanın fiziksel durumunu seçin." }),
  }),
  description: z
    .string({ required_error: "Eşya açıklaması zorunludur." })
    .trim()
    .min(
      10,
      "Komşuların eşyayı tanıması için en az 10 karakter açıklama yazın.",
    )
    .max(3000, "Açıklama en fazla 3000 karakter olabilir.")
    .refine((val) => !containsExactStreetAddress(val), {
      message:
        "Güvenliğiniz için açıklamada açık ev, apartman veya daire adresi paylaşmayın.",
    }),
  tags: z
    .array(aiTagSchema)
    .max(8, "En fazla 8 etiket ekleyebilirsiniz.")
    .default([]),
  image: uploadedItemImageInputSchema,
});

export const itemWizardStep2Schema = z.object({
  sharingType: z.enum(ITEM_SHARING_TYPES, {
    errorMap: () => ({ message: "Lütfen paylaşım türünü seçin." }),
  }),
  maxBorrowDays: z
    .number({
      invalid_type_error: "Maksimum ödünç süresi sayı olmalıdır.",
    })
    .int("Ödünç süresi tam gün olmalıdır.")
    .min(1, "Ödünç süresi en az 1 gün olmalıdır.")
    .max(90, "Ödünç süresi en fazla 90 gün olabilir."),
  depositNote: z
    .string()
    .trim()
    .max(280, "Teslim ve kullanım notu en fazla 280 karakter olabilir.")
    .refine((val) => !val || !containsExactStreetAddress(val), {
      message:
        "Teslim notunda açık ev/daire adresi yerine genel buluşma tercihi (ör. meydan, kampüs girişi) yazın.",
    })
    .optional(),
});

export const itemWizardStep3Schema = z.object({
  cityName: z
    .string({ required_error: "Şehir adı zorunludur." })
    .trim()
    .min(2, "Şehir adı en az 2 karakter olmalıdır.")
    .max(80, "Şehir adı en fazla 80 karakter olabilir.")
    .refine((val) => !containsExactStreetAddress(val), {
      message: "Şehir alanında sokak veya bina numarası kullanılamaz.",
    }),
  districtName: z
    .string({ required_error: "İlçe adı zorunludur." })
    .trim()
    .min(2, "İlçe adı en az 2 karakter olmalıdır.")
    .max(120, "İlçe adı en fazla 120 karakter olabilir.")
    .refine((val) => !containsExactStreetAddress(val), {
      message: "İlçe alanında sokak veya bina numarası kullanılamaz.",
    }),
  neighborhoodName: z
    .string({ required_error: "Mahalle veya kampüs adı zorunludur." })
    .trim()
    .min(2, "Mahalle adı en az 2 karakter olmalıdır.")
    .max(120, "Mahalle adı en fazla 120 karakter olabilir.")
    .refine((val) => !containsExactStreetAddress(val), {
      message:
        "Güvenliğiniz için açık sokak, apartman veya daire numarası girmeyin. Yalnızca mahalle veya kampüs adı yazın.",
    }),
  location: coordinatesInputSchema.refine(
    (loc) => loc.radiusMeters >= MIN_PRIVACY_RADIUS_METERS,
    {
      message: `Gizlilik yarıçapı en az ${MIN_PRIVACY_RADIUS_METERS}m olmalıdır.`,
    },
  ),
});

export const publishItemFormSchema = itemWizardStep1Schema
  .merge(itemWizardStep2Schema)
  .merge(itemWizardStep3Schema)
  .extend({
    aiConfidence: z.number().min(0).max(1).nullable().optional(),
  });

export type PublishItemFormInput = z.infer<typeof publishItemFormSchema>;

export const updateItemFormSchema = z.object({
  itemId: uuidSchema,
  title: itemWizardStep1Schema.shape.title,
  category: itemWizardStep1Schema.shape.category,
  condition: itemWizardStep1Schema.shape.condition,
  description: itemWizardStep1Schema.shape.description,
  tags: itemWizardStep1Schema.shape.tags,
  image: uploadedItemImageInputSchema.optional(),
  sharingType: itemWizardStep2Schema.shape.sharingType,
  maxBorrowDays: itemWizardStep2Schema.shape.maxBorrowDays,
  depositNote: itemWizardStep2Schema.shape.depositNote,
  cityName: itemWizardStep3Schema.shape.cityName,
  districtName: itemWizardStep3Schema.shape.districtName,
  neighborhoodName: itemWizardStep3Schema.shape.neighborhoodName,
  location: itemWizardStep3Schema.shape.location,
});

export type UpdateItemFormInput = z.infer<typeof updateItemFormSchema>;

export const toggleItemAvailabilitySchema = z.object({
  itemId: uuidSchema,
  nextStatus: z.enum(["AVAILABLE", "PAUSED"], {
    errorMap: () => ({
      message:
        "İlan durumu yalnızca 'Müsait' veya 'Paylaşıma Kapalı (Duraklatıldı)' olarak değiştirilebilir.",
    }),
  }),
});

export const deleteOwnedItemSchema = z.object({
  itemId: uuidSchema,
});
