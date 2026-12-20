import { z } from "zod";
import { uuidSchema } from "./schemas";

const sixDigitCodeSchema = z
  .string({ required_error: "6 haneli doğrulama kodu zorunludur." })
  .trim()
  .regex(
    /^\d{6}$/,
    "Doğrulama kodu tam olarak 6 rakamdan oluşmalıdır (örn. 482915).",
  );

const isoDateStringSchema = z
  .string({ required_error: "Tarih seçimi zorunludur." })
  .trim()
  .refine(
    (value) => {
      if (!/^\d{4}-\d{2}-\d{2}/.test(value)) {
        return false;
      }
      const parsed = new Date(value);
      return !Number.isNaN(parsed.getTime());
    },
    { message: "Geçerli bir tarih formatı (YYYY-AA-GG) gönderilmelidir." },
  );

export const createBorrowRequestActionSchema = z
  .object({
    itemId: uuidSchema,
    startDate: isoDateStringSchema,
    endDate: isoDateStringSchema,
    requestNote: z
      .string()
      .trim()
      .max(500, "Talep notu en fazla 500 karakter olabilir.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined)),
  })
  .refine(
    (data) => data.endDate.slice(0, 10) >= data.startDate.slice(0, 10),
    {
      message: "İade tarihi, başlangıç tarihinden önce olamaz.",
      path: ["endDate"],
    },
  );

export const approveBorrowRequestSchema = z.object({
  requestId: uuidSchema,
  responseNote: z
    .string()
    .trim()
    .max(500, "Yanıt notu en fazla 500 karakter olabilir.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
});

export const rejectBorrowRequestSchema = z.object({
  requestId: uuidSchema,
  responseNote: z
    .string()
    .trim()
    .max(500, "Ret nedeni en fazla 500 karakter olabilir.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
});

export const cancelBorrowRequestSchema = z.object({
  requestId: uuidSchema,
  reasonNote: z
    .string()
    .trim()
    .max(500, "İptal notu en fazla 500 karakter olabilir.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined)),
});

export const confirmHandoverSchema = z.object({
  requestId: uuidSchema,
  code: sixDigitCodeSchema,
});

export const confirmReturnSchema = z.object({
  requestId: uuidSchema,
  code: sixDigitCodeSchema,
});

export const regenerateOneTimeCodeSchema = z.object({
  requestId: uuidSchema,
});

export type CreateBorrowRequestActionInput = z.output<
  typeof createBorrowRequestActionSchema
>;
export type ApproveBorrowRequestInput = z.output<
  typeof approveBorrowRequestSchema
>;
export type RejectBorrowRequestInput = z.output<
  typeof rejectBorrowRequestSchema
>;
export type CancelBorrowRequestInput = z.output<
  typeof cancelBorrowRequestSchema
>;
export type ConfirmHandoverInput = z.output<typeof confirmHandoverSchema>;
export type ConfirmReturnInput = z.output<typeof confirmReturnSchema>;
export type RegenerateOneTimeCodeInput = z.output<
  typeof regenerateOneTimeCodeSchema
>;
