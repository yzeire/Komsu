import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  listNotificationsForUser,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/notifications/notification-service";
import {
  listMessagesQuerySchema,
  markNotificationReadSchema,
  validateWithZod,
} from "@/lib/validations";

export async function GET(request: Request) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Oturum açmanız gerekiyor." } },
      { status: 401 },
    );
  }

  const url = new URL(request.url);
  const queryCheck = validateWithZod(listMessagesQuerySchema, {
    cursorCreatedAt: url.searchParams.get("cursorCreatedAt") ?? undefined,
    cursorId: url.searchParams.get("cursorId") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!queryCheck.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: queryCheck.message } },
      { status: 400 },
    );
  }

  const feed = await listNotificationsForUser(sessionUser.id, {
    limit: queryCheck.data.limit,
    cursorCreatedAt: queryCheck.data.cursorCreatedAt,
    cursorId: queryCheck.data.cursorId,
  });

  return NextResponse.json({
    ok: true,
    ...feed,
  });
}

export async function PATCH(request: Request) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Oturum açmanız gerekiyor." } },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    markAll?: boolean;
    notificationId?: string;
  };

  if (body.markAll) {
    const result = await markAllNotificationsAsRead(sessionUser.id);
    return NextResponse.json({
      ok: result.ok,
      updatedCount: result.updatedCount,
      unreadCount: result.unreadCount,
    });
  }

  const parsed = validateWithZod(markNotificationReadSchema, {
    notificationId: body.notificationId,
  });
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: parsed.message } },
      { status: 400 },
    );
  }

  const result = await markNotificationAsRead(
    sessionUser.id,
    parsed.data.notificationId,
  );
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: result.message } },
      { status: 403 },
    );
  }

  return NextResponse.json({
    ok: true,
    unreadCount: result.unreadCount,
  });
}
