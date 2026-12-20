import { z } from "zod";
import {
  ITEM_CATEGORIES,
  NEED_REQUEST_STATUSES,
  NEED_URGENCIES,
} from "./enums";
import { uuidSchema } from "./schemas";
import { DEFAULT_PRIVACY_RADIUS_METERS } from "../security/location-privacy";

export const ALLOWED_NEED_RADIUS_METERS = [500, 1000, 2000, 5000] as const;
export type NeedRadiusMeters = (typeof ALLOWED_NEED_RADIUS_METERS)[number];

export const createNeedFormSchema = z
  .object({
    title: z
      .string({ required_error: "İhtiyaç başlığı zorunludur." })
      .trim()
      .min(4, "İhtiyaç başlığı en az 4 karakter olmalıdır.")
      .max(140, "İhtiyaç başlığı en fazla 140 karakter olabilir."),
    description: z
      .string({ required_error: "İhtiyaç açıklaması zorunludur." })
      .trim()
      .min(
        10,
        "Komşuların yardımcı olabilmesi için en az 10 karakter açıklama yazın.",
      )
      .max(2000, "İhtiyaç açıklaması en fazla 2000 karakter olabilir."),
    category: z.enum(ITEM_CATEGORIES, {
      errorMap: () => ({ message: "Lütfen bir kategori seçin." }),
    }),
    urgency: z
      .enum(NEED_URGENCIES, {
        errorMap: () => ({ message: "Lütfen aciliyet durumunu seçin." }),
      })
      .default("MEDIUM"),
    neededFrom: z
      .string()
      .trim()
      .optional()
      .transform((val) => (val ? new Date(val) : undefined))
      .refine((d) => !d || !Number.isNaN(d.getTime()), {
        message: "Geçerli bir başlangıç tarihi seçin.",
      }),
    neededUntil: z
      .string()
      .trim()
      .optional()
      .transform((val) => (val ? new Date(val) : undefined))
      .refine((d) => !d || !Number.isNaN(d.getTime()), {
        message: "Geçerli bir bitiş tarihi seçin.",
      }),
    neighborhoodName: z.string().trim().max(120).optional(),
    districtName: z.string().trim().max(120).optional(),
    cityName: z.string().trim().max(80).optional(),
    approxLat: z.coerce.number().min(-90).max(90).optional(),
    approxLng: z.coerce.number().min(-180).max(180).optional(),
    approxRadiusMeters: z.coerce
      .number()
      .int()
      .min(300)
      .max(5000)
      .default(DEFAULT_PRIVACY_RADIUS_METERS),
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

export type CreateNeedFormInput = z.input<typeof createNeedFormSchema>;
export type CreateNeedParsedInput = z.output<typeof createNeedFormSchema>;

export const offerNeedHelpSchema = z.object({
  needRequestId: uuidSchema,
  itemId: uuidSchema.optional(),
  message: z
    .string()
    .trim()
    .max(500, "Teklif notu en fazla 500 karakter olabilir.")
    .optional(),
});

export type OfferNeedHelpInput = z.infer<typeof offerNeedHelpSchema>;

export const updateNeedStatusSchema = z.object({
  needRequestId: uuidSchema,
  status: z.enum(["FULFILLED", "CLOSED"] as const, {
    errorMap: () => ({
      message: "İhtiyaç yalnızca Karşılandı veya Kapatıldı olarak güncellenebilir.",
    }),
  }),
});

export type UpdateNeedStatusInput = z.infer<typeof updateNeedStatusSchema>;

export const needFeedQuerySchema = z.object({
  category: z.enum(ITEM_CATEGORIES).optional(),
  urgency: z.enum(NEED_URGENCIES).optional(),
  status: z.enum(NEED_REQUEST_STATUSES).optional(),
  radiusMeters: z.coerce
    .number()
    .int()
    .refine(
      (v): v is NeedRadiusMeters =>
        (ALLOWED_NEED_RADIUS_METERS as readonly number[]).includes(v),
      { message: "Yarıçap 500, 1000, 2000 veya 5000 metre olmalıdır." },
    )
    .default(2000),
  limit: z.coerce.number().int().min(1).max(40).default(20),
});

export type NeedFeedQueryInput = z.input<typeof needFeedQuerySchema>;
