import { z } from "zod";
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  ITEM_SHARING_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  NEED_URGENCIES,
  REPORT_REASONS,
} from "./enums";
import { MIN_PRIVACY_RADIUS_METERS } from "../security/location-privacy";

export const uuidSchema = z
  .string({ required_error: "Kimlik bilgisi zorunludur." })
  .uuid("Geçerli bir kimlik (UUID) formatı gönderilmelidir.");

export const coordinatesInputSchema = z.object({
  lat: z
    .number({
      required_error: "Konum enlem bilgisi zorunludur.",
      invalid_type_error: "Enlem sayısal bir değer olmalıdır.",
    })
    .min(-90, "Enlem -90 ile 90 arasında olmalıdır.")
    .max(90, "Enlem -90 ile 90 arasında olmalıdır."),
  lng: z
    .number({
      required_error: "Konum boylam bilgisi zorunludur.",
      invalid_type_error: "Boylam sayısal bir değer olmalıdır.",
    })
    .min(-180, "Boylam -180 ile 180 arasında olmalıdır.")
    .max(180, "Boylam -180 ile 180 arasında olmalıdır."),
  radiusMeters: z
    .number()
    .int("Gizlilik yarıçapı tam sayı olmalıdır.")
    .min(
      MIN_PRIVACY_RADIUS_METERS,
      `Konum gizliliği için yarıçap en az ${MIN_PRIVACY_RADIUS_METERS} metre olmalıdır.`,
    )
    .max(5000, "Gizlilik yarıçapı en fazla 5000 metre olabilir.")
    .default(500),
});

export const userProfileUpdateSchema = z.object({
  fullName: z
    .string({ required_error: "Ad soyad alanı zorunludur." })
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(120, "Ad soyad en fazla 120 karakter olabilir."),
  displayName: z
    .string({ required_error: "Görünen ad zorunludur." })
    .trim()
    .min(2, "Görünen ad en az 2 karakter olmalıdır.")
    .max(60, "Görünen ad en fazla 60 karakter olabilir."),
  bio: z
    .string()
    .trim()
    .max(500, "Hakkımda yazısı en fazla 500 karakter olabilir.")
    .optional(),
  neighborhoodName: z
    .string()
    .trim()
    .min(2, "Mahalle adı en az 2 karakter olmalıdır.")
    .max(120, "Mahalle adı en fazla 120 karakter olabilir.")
    .optional(),
  districtName: z
    .string()
    .trim()
    .max(120, "İlçe adı en fazla 120 karakter olabilir.")
    .optional(),
  cityName: z
    .string()
    .trim()
    .max(80, "Şehir adı en fazla 80 karakter olabilir.")
    .optional(),
  location: coordinatesInputSchema.optional(),
});

export const itemImageUploadSchema = z.object({
  fileName: z
    .string({ required_error: "Dosya adı zorunludur." })
    .trim()
    .min(1, "Dosya adı boş olamaz.")
    .max(255, "Dosya adı çok uzun.")
    .refine(
      (name) => {
        const lower = name.toLowerCase();
        return ALLOWED_IMAGE_EXTENSIONS.some((ext) => lower.endsWith(ext));
      },
      {
        message:
          "Dosya uzantısı desteklenmiyor. Lütfen .webp, .jpg, .jpeg, .png veya .avif uzantılı bir görsel seçin.",
      },
    ),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES, {
    errorMap: () => ({
      message:
        "Yalnızca WebP, JPEG, PNG veya AVIF formatında görsel yükleyebilirsiniz.",
    }),
  }),
  sizeBytes: z
    .number({ required_error: "Dosya boyutu zorunludur." })
    .int()
    .positive("Dosya boyutu 0'dan büyük olmalıdır.")
    .max(
      MAX_IMAGE_SIZE_BYTES,
      "Görsel boyutu en fazla 5 MB olabilir. Lütfen daha küçük bir fotoğraf seçin.",
    ),
  altText: z
    .string({ required_error: "Görsel açıklaması zorunludur." })
    .trim()
    .min(
      3,
      "Erişilebilirlik için görsel açıklaması en az 3 karakter olmalıdır.",
    )
    .max(200, "Görsel açıklaması en fazla 200 karakter olabilir."),
});

export const createItemSchema = z.object({
  title: z
    .string({ required_error: "Eşya başlığı zorunludur." })
    .trim()
    .min(3, "Eşya başlığı en az 3 karakter olmalıdır.")
    .max(140, "Eşya başlığı en fazla 140 karakter olabilir."),
  description: z
    .string({ required_error: "Eşya açıklaması zorunludur." })
    .trim()
    .min(
      10,
      "Komşuların eşyayı tanıması için en az 10 karakter açıklama yazın.",
    )
    .max(3000, "Açıklama en fazla 3000 karakter olabilir."),
  category: z.enum(ITEM_CATEGORIES, {
    errorMap: () => ({ message: "Lütfen geçerli bir eşya kategorisi seçin." }),
  }),
  condition: z
    .enum(ITEM_CONDITIONS, {
      errorMap: () => ({ message: "Lütfen eşyanın kullanım durumunu seçin." }),
    })
    .default("GOOD"),
  sharingType: z
    .enum(ITEM_SHARING_TYPES, {
      errorMap: () => ({ message: "Lütfen geçerli bir paylaşım türü seçin." }),
    })
    .default("BORROW"),
  maxBorrowDays: z
    .number({
      invalid_type_error: "Maksimum ödünç süresi sayı olmalıdır.",
    })
    .int("Ödünç süresi tam gün olmalıdır.")
    .min(1, "Ödünç süresi en az 1 gün olmalıdır.")
    .max(90, "Ödünç süresi en fazla 90 gün olabilir.")
    .default(7),
  depositNote: z
    .string()
    .trim()
    .max(280, "Teslim notu en fazla 280 karakter olabilir.")
    .optional(),
  neighborhoodName: z
    .string()
    .trim()
    .max(120, "Mahalle adı en fazla 120 karakter olabilir.")
    .optional(),
  location: coordinatesInputSchema,
});

export const createBorrowRequestSchema = z
  .object({
    itemId: uuidSchema,
    startDate: z.coerce.date({
      errorMap: () => ({ message: "Geçerli bir başlangıç tarihi seçin." }),
    }),
    endDate: z.coerce.date({
      errorMap: () => ({ message: "Geçerli bir iade tarihi seçin." }),
    }),
    requestNote: z
      .string()
      .trim()
      .max(500, "Talep notu en fazla 500 karakter olabilir.")
      .optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "İade tarihi, başlangıç tarihinden önce olamaz.",
    path: ["endDate"],
  });

export const createMessageSchema = z.object({
  borrowRequestId: uuidSchema,
  content: z
    .string({ required_error: "Mesaj içeriği boş olamaz." })
    .trim()
    .min(1, "Lütfen göndermek için bir mesaj yazın.")
    .max(2000, "Mesajınız en fazla 2000 karakter olabilir."),
});

export const createReviewSchema = z.object({
  borrowRequestId: uuidSchema,
  targetUserId: uuidSchema,
  rating: z
    .number({ required_error: "Puan seçimi zorunludur." })
    .int("Puan tam sayı olmalıdır.")
    .min(1, "En az 1 yıldız vermelisiniz.")
    .max(5, "En fazla 5 yıldız verebilirsiniz."),
  comment: z
    .string()
    .trim()
    .max(1000, "Değerlendirme yorumu en fazla 1000 karakter olabilir.")
    .optional(),
  isOnTime: z.boolean().default(true),
  isItemClean: z.boolean().default(true),
});

export const createNeedRequestSchema = z
  .object({
    title: z
      .string({ required_error: "İhtiyaç başlığı zorunludur." })
      .trim()
      .min(3, "İhtiyaç başlığı en az 3 karakter olmalıdır.")
      .max(140, "İhtiyaç başlığı en fazla 140 karakter olabilir."),
    description: z
      .string({ required_error: "İhtiyaç açıklaması zorunludur." })
      .trim()
      .min(10, "Komşuların yardımcı olabilmesi için en az 10 karakter yazın.")
      .max(2000, "İhtiyaç açıklaması en fazla 2000 karakter olabilir."),
    category: z.enum(ITEM_CATEGORIES, {
      errorMap: () => ({ message: "Lütfen bir kategori seçin." }),
    }),
    urgency: z
      .enum(NEED_URGENCIES, {
        errorMap: () => ({ message: "Lütfen aciliyet durumunu seçin." }),
      })
      .default("MEDIUM"),
    neededFrom: z.coerce.date().optional(),
    neededUntil: z.coerce.date().optional(),
    neighborhoodName: z.string().trim().max(120).optional(),
    location: coordinatesInputSchema,
  })
  .refine(
    (data) =>
      !data.neededFrom ||
      !data.neededUntil ||
      data.neededUntil >= data.neededFrom,
    {
      message: "Bitiş tarihi başlangıç tarihinden önce olamaz.",
      path: ["neededUntil"],
    },
  );

export const createReportSchema = z
  .object({
    reportedUserId: uuidSchema.optional(),
    reportedItemId: uuidSchema.optional(),
    borrowRequestId: uuidSchema.optional(),
    reportedMessageId: uuidSchema.optional(),
    reason: z.enum(REPORT_REASONS, {
      errorMap: () => ({ message: "Lütfen bildirim nedenini seçin." }),
    }),
    details: z
      .string({ required_error: "Bildirim açıklaması zorunludur." })
      .trim()
      .min(
        15,
        "İnceleme yapabilmemiz için lütfen en az 15 karakter detay yazın.",
      )
      .max(1500, "Bildirim detayı en fazla 1500 karakter olabilir."),
  })
  .refine(
    (data) =>
      Boolean(
        data.reportedUserId ||
          data.reportedItemId ||
          data.borrowRequestId ||
          data.reportedMessageId,
      ),
    {
      message:
        "Bildirim oluşturmak için ilgili kullanıcı, ilan, mesaj veya paylaşım talebi belirtilmelidir.",
      path: ["reason"],
    },
  );

export const cursorPaginationSchema = z.object({
  cursorId: uuidSchema.optional(),
  cursorCreatedAt: z.coerce.date().optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1, "Sayfa boyutu en az 1 olmalıdır.")
    .max(50, "Tek seferde en fazla 50 kayıt getirilebilir.")
    .default(20),
});
