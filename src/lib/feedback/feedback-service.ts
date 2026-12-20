import "server-only";
import { sanitizeChatMessageContent } from "@/lib/messaging/message-sanitizer";
import { captureMessage, scrubSensitiveString } from "@/lib/monitoring/sentry";
import {
  createFeedbackSchema,
  type CreateFeedbackInput,
  type FeedbackCategory,
} from "@/lib/validations/feedback";

export interface PilotFeedbackRecord {
  id: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
  pagePath: string;
  submittedByAuthenticatedUser: boolean;
  createdAt: string;
}

const MAX_IN_MEMORY_FEEDBACK_RECORDS = 250;
const feedbackStore: PilotFeedbackRecord[] = [];

export async function submitPilotFeedback(
  rawInput: unknown,
  options?: { isAuthenticated?: boolean },
): Promise<
  | { ok: true; record: PilotFeedbackRecord }
  | { ok: false; error: string }
> {
  const parsed = createFeedbackSchema.safeParse(rawInput);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      ok: false,
      error: firstIssue?.message ?? "Geçersiz geri bildirim formu.",
    };
  }

  const input: CreateFeedbackInput = parsed.data;
  const cleanedMessage = scrubSensitiveString(
    sanitizeChatMessageContent(input.message).cleanContent,
  ).trim();

  if (cleanedMessage.length < 10) {
    return {
      ok: false,
      error: "Geri bildirim metni geçerli karakterlerle en az 10 karakter olmalıdır.",
    };
  }

  const record: PilotFeedbackRecord = {
    id: crypto.randomUUID(),
    category: input.category,
    rating: input.rating,
    message: cleanedMessage,
    pagePath: input.pagePath ?? "/",
    submittedByAuthenticatedUser: Boolean(options?.isAuthenticated),
    createdAt: new Date().toISOString(),
  };

  feedbackStore.unshift(record);
  if (feedbackStore.length > MAX_IN_MEMORY_FEEDBACK_RECORDS) {
    feedbackStore.length = MAX_IN_MEMORY_FEEDBACK_RECORDS;
  }

  await captureMessage(`Pilot geri bildirimi (${record.category})`, "info", {
    runtime: "nodejs",
    route: record.pagePath,
    tags: {
      feedbackCategory: record.category,
      rating: String(record.rating),
    },
    extra: {
      feedbackId: record.id,
      pagePath: record.pagePath,
      authenticated: record.submittedByAuthenticatedUser,
    },
  });

  return { ok: true, record };
}

export function listPilotFeedbackForTests(): PilotFeedbackRecord[] {
  return [...feedbackStore];
}

export function clearPilotFeedbackForTests(): void {
  feedbackStore.length = 0;
}
