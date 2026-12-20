"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  markThreadMessagesAsRead,
  sendThreadMessage,
  type ChatMessageView,
} from "@/lib/messaging/messaging-service";
import {
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/notifications/notification-service";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import {
  markNotificationReadSchema,
  markThreadReadSchema,
  sendMessageInputSchema,
  validateWithZod,
} from "@/lib/validations";

export interface SendMessageActionResult {
  ok: boolean;
  message: string;
  chatMessage?: ChatMessageView;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  fieldErrors?: Record<string, string[]>;
}

export interface MarkReadActionResult {
  ok: boolean;
  message?: string;
  updatedCount?: number;
  readAtIso?: string | null;
  unreadCount?: number;
}

export async function sendMessageAction(
  rawInput: unknown,
): Promise<SendMessageActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Mesaj göndermek için önce oturum açmalısınız.",
    };
  }

  const hdrs = await headers();
  const rl = await checkRateLimit(
    "messaging",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rl.success) {
    return {
      ok: false,
      message: rl.message,
      rateLimited: true,
      retryAfterSeconds: rl.retryAfterSeconds,
    };
  }

  const parsed = validateWithZod(sendMessageInputSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await sendThreadMessage({
    sessionUser,
    borrowRequestId: parsed.data.borrowRequestId,
    content: parsed.data.content,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidatePath("/mesajlar");
  revalidatePath(`/mesajlar/${parsed.data.borrowRequestId}`);
  return {
    ok: true,
    message: outcome.message,
    chatMessage: outcome.chatMessage,
  };
}

export async function markThreadReadAction(
  rawInput: unknown,
): Promise<MarkReadActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return { ok: false, message: "Oturum açmanız gerekiyor." };
  }

  const parsed = validateWithZod(markThreadReadSchema, rawInput);
  if (!parsed.ok) {
    return { ok: false, message: parsed.message };
  }

  const outcome = await markThreadMessagesAsRead(
    sessionUser.id,
    parsed.data.borrowRequestId,
  );

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidatePath("/mesajlar");
  return {
    ok: true,
    updatedCount: outcome.updatedCount,
    readAtIso: outcome.readAtIso,
  };
}

export async function markNotificationReadAction(
  rawInput: unknown,
): Promise<MarkReadActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return { ok: false, message: "Oturum açmanız gerekiyor." };
  }

  const parsed = validateWithZod(markNotificationReadSchema, rawInput);
  if (!parsed.ok) {
    return { ok: false, message: parsed.message };
  }

  const outcome = await markNotificationAsRead(
    sessionUser.id,
    parsed.data.notificationId,
  );

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
      unreadCount: outcome.unreadCount,
    };
  }

  return {
    ok: true,
    unreadCount: outcome.unreadCount,
  };
}

export async function markAllNotificationsReadAction(): Promise<MarkReadActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return { ok: false, message: "Oturum açmanız gerekiyor." };
  }

  const outcome = await markAllNotificationsAsRead(sessionUser.id);
  return {
    ok: outcome.ok,
    updatedCount: outcome.updatedCount,
    unreadCount: outcome.unreadCount,
  };
}
