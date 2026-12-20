import { z } from "zod";
import { uuidSchema } from "./schemas";

export interface QuickReplyTemplate {
  id: string;
  label: string;
  text: string;
}

export const QUICK_REPLY_TEMPLATES: readonly QuickReplyTemplate[] = [
  {
    id: "tomorrow-18",
    label: "Yarın 18:00 uygun mu?",
    text: "Yarın 18:00 uygun mu?",
  },
  {
    id: "received",
    label: "Teslim aldım",
    text: "Teslim aldım, çok teşekkür ederim!",
  },
  {
    id: "meeting-point",
    label: "Buluşma noktası?",
    text: "Mahalle içinde hangi ortak noktada buluşalım?",
  },
  {
    id: "return-ready",
    label: "İade için hazırım",
    text: "Eşyayı iade etmek için hazırım, ne zaman uygunsunuz?",
  },
  {
    id: "thanks",
    label: "Teşekkürler!",
    text: "Çok teşekkür ederim komşum!",
  },
] as const;

export const sendMessageInputSchema = z.object({
  borrowRequestId: uuidSchema,
  content: z
    .string({ required_error: "Mesaj içeriği boş olamaz." })
    .trim()
    .min(1, "Lütfen göndermek için bir mesaj yazın.")
    .max(2000, "Mesajınız en fazla 2000 karakter olabilir."),
});

export type SendMessageInput = z.infer<typeof sendMessageInputSchema>;

export const listMessagesQuerySchema = z.object({
  cursorCreatedAt: z.string().datetime().optional(),
  cursorId: uuidSchema.optional(),
  limit: z.coerce
    .number()
    .int("Sayfa boyutu tam sayı olmalıdır.")
    .min(1, "En az 1 mesaj istenmelidir.")
    .max(50, "Tek seferde en fazla 50 mesaj yüklenebilir.")
    .default(20),
});

export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;

export const markThreadReadSchema = z.object({
  borrowRequestId: uuidSchema,
});

export type MarkThreadReadInput = z.infer<typeof markThreadReadSchema>;

export const markNotificationReadSchema = z.object({
  notificationId: uuidSchema,
});

export type MarkNotificationReadInput = z.infer<
  typeof markNotificationReadSchema
>;
