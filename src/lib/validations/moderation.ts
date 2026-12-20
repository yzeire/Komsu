import { z } from "zod";
import { REPORT_REASONS, REPORT_STATUSES } from "./enums";
import { uuidSchema } from "./schemas";

/**
 * İade sonrası iki taraflı değerlendirme gönderimi.
 * Not: `targetUserId` istemciden güvenilerek alınmaz; sunucu `borrowRequestId`
 * üzerinden oturumdaki kullanıcının karşı tarafını deterministik olarak belirler (IDOR koruması).
 */
export const submitBorrowReviewSchema = z.object({
  borrowRequestId: uuidSchema,
  rating: z
    .number({
      required_error: "Lütfen 1 ile 5 arasında yıldız puanı seçin.",
      invalid_type_error: "Puan sayısal olmalıdır.",
    })
    .int("Puan tam sayı olmalıdır.")
    .min(1, "En az 1 yıldız vermelisiniz.")
    .max(5, "En fazla 5 yıldız verebilirsiniz."),
  comment: z
    .string()
    .trim()
    .max(500, "Değerlendirme yorumu en fazla 500 karakter olabilir.")
    .optional(),
  isOnTime: z.boolean().default(true),
  isItemClean: z.boolean().default(true),
});

export type SubmitBorrowReviewInput = z.output<typeof submitBorrowReviewSchema>;

export const submitReportActionSchema = z
  .object({
    reportedUserId: uuidSchema.optional(),
    reportedItemId: uuidSchema.optional(),
    borrowRequestId: uuidSchema.optional(),
    reportedMessageId: uuidSchema.optional(),
    reason: z.enum(REPORT_REASONS, {
      errorMap: () => ({ message: "Lütfen bir bildirim nedeni seçin." }),
    }),
    details: z
      .string({ required_error: "Bildirim açıklaması zorunludur." })
      .trim()
      .min(
        15,
        "Moderasyon ekibinin inceleyebilmesi için lütfen en az 15 karakter açıklama yazın.",
      )
      .max(1500, "Bildirim açıklaması en fazla 1500 karakter olabilir."),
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
        "Rapor göndermek için bir ilan, kullanıcı, mesaj veya paylaşım talebi belirtilmelidir.",
      path: ["reason"],
    },
  );

export type SubmitReportActionInput = z.output<typeof submitReportActionSchema>;

export const moderateReportUpdateSchema = z.object({
  reportId: uuidSchema,
  status: z.enum(REPORT_STATUSES, {
    errorMap: () => ({ message: "Geçerli bir moderasyon durumu seçin." }),
  }),
  resolutionNote: z
    .string()
    .trim()
    .max(1000, "Çözüm notu en fazla 1000 karakter olabilir.")
    .optional(),
  archiveReportedItem: z.boolean().default(false),
});

export type ModerateReportUpdateInput = z.output<
  typeof moderateReportUpdateSchema
>;

export const aiContentModerationRequestSchema = z.object({
  title: z
    .string({ required_error: "Başlık zorunludur." })
    .trim()
    .min(2, "Başlık en az 2 karakter olmalıdır.")
    .max(140, "Başlık en fazla 140 karakter olabilir."),
  description: z
    .string({ required_error: "Açıklama zorunludur." })
    .trim()
    .min(5, "Açıklama en az 5 karakter olmalıdır.")
    .max(3000, "Açıklama en fazla 3000 karakter olabilir."),
  tags: z.array(z.string().trim().max(40)).max(10).default([]),
});

export type AiContentModerationRequestInput = z.output<
  typeof aiContentModerationRequestSchema
>;
