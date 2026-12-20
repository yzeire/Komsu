import { z } from "zod";

export const FEEDBACK_CATEGORIES = [
  "BUG",
  "UX_IMPROVEMENT",
  "FEATURE_REQUEST",
  "PILOT_EXPERIENCE",
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  BUG: "Hata Bildirimi",
  UX_IMPROVEMENT: "Deneyim & Arayüz Önerisi",
  FEATURE_REQUEST: "Yeni Özellik Talebi",
  PILOT_EXPERIENCE: "Pilot Mahalle / Kampüs Geri Bildirimi",
};

export const createFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, {
    message: "Lütfen bir geri bildirim kategorisi seçin.",
  }),
  rating: z
    .number({ invalid_type_error: "Lütfen 1 ile 5 arasında bir puan seçin." })
    .int()
    .min(1, "En az 1 yıldız seçebilirsiniz.")
    .max(5, "En fazla 5 yıldız seçebilirsiniz."),
  message: z
    .string()
    .trim()
    .min(10, "Lütfen en az 10 karakterlik bir geri bildirim yazın.")
    .max(1000, "Geri bildirim metni en fazla 1000 karakter olabilir."),
  pagePath: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((val) => {
      if (!val || !val.startsWith("/")) {
        return "/";
      }
      return val.split("?")[0] || "/";
    }),
});

export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;
