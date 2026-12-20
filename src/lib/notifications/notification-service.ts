import "server-only";
import { randomUUID } from "node:crypto";
import {
  getLocalDevState,
  type LocalNotificationRecord,
} from "@/lib/auth/local-dev-store";
import { formatTurkishDateShort } from "@/lib/borrow/calendar-utils";
import {
  sendCriticalEmailNotification,
  type CriticalEmailEventType,
} from "@/lib/notifications/email-service";
import { prisma } from "@/lib/prisma";
import { sanitizeUserPlainText } from "@/lib/security/safe-text";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type { NotificationTypeValue } from "@/lib/validations/enums";

export interface NotificationItemView {
  id: string;
  userId: string;
  type: NotificationTypeValue;
  title: string;
  body: string;
  href: string | null;
  borrowRequestId: string | null;
  isRead: boolean;
  readAtIso: string | null;
  emailSentAtIso: string | null;
  createdAtIso: string;
}

export interface NotificationsFeedResult {
  notifications: NotificationItemView[];
  unreadCount: number;
  hasMore: boolean;
  nextCursor: { createdAt: string; id: string } | null;
}

export interface CreateNotificationParams {
  userId: string;
  type: NotificationTypeValue;
  title: string;
  body: string;
  href?: string | null;
  borrowRequestId?: string | null;
  emailContext?: {
    to: string;
    recipientDisplayName: string;
    eventType: CriticalEmailEventType;
    itemTitle: string;
    counterpartDisplayName: string;
    startDateLabel?: string;
    endDateLabel?: string;
  };
}

function mapNotificationRecordToView(
  record: LocalNotificationRecord,
): NotificationItemView {
  return {
    id: record.id,
    userId: record.userId,
    type: record.type,
    title: record.title,
    body: record.body,
    href: record.href,
    borrowRequestId: record.borrowRequestId,
    isRead: record.isRead,
    readAtIso: record.readAt ? record.readAt.toISOString() : null,
    emailSentAtIso: record.emailSentAt ? record.emailSentAt.toISOString() : null,
    createdAtIso: record.createdAt.toISOString(),
  };
}

export async function createNotification(
  params: CreateNotificationParams,
): Promise<NotificationItemView> {
  const safeTitle = sanitizeUserPlainText(params.title, {
    allowNewlines: false,
    maxLength: 160,
  });
  const safeBody = sanitizeUserPlainText(params.body, {
    allowNewlines: false,
    maxLength: 500,
  });
  const safeHref =
    params.href && params.href.startsWith("/")
      ? params.href.slice(0, 255)
      : null;

  let emailSentAt: Date | null = null;
  if (params.emailContext) {
    const emailResult = await sendCriticalEmailNotification({
      to: params.emailContext.to,
      recipientDisplayName: params.emailContext.recipientDisplayName,
      eventType: params.emailContext.eventType,
      itemTitle: params.emailContext.itemTitle,
      counterpartDisplayName: params.emailContext.counterpartDisplayName,
      startDateLabel: params.emailContext.startDateLabel,
      endDateLabel: params.emailContext.endDateLabel,
      actionPath: safeHref ?? "/talepler",
    });
    if (emailResult.sent) {
      emailSentAt = new Date();
    }
  }

  if (isDatabaseConfigured()) {
    const created = await prisma.notification.create({
      data: {
        userId: params.userId,
        type: params.type,
        title: safeTitle,
        body: safeBody,
        href: safeHref,
        borrowRequestId: params.borrowRequestId ?? null,
        emailSentAt,
      },
    });

    return {
      id: created.id,
      userId: created.userId,
      type: created.type,
      title: created.title,
      body: created.body,
      href: created.href,
      borrowRequestId: created.borrowRequestId,
      isRead: created.isRead,
      readAtIso: created.readAt ? created.readAt.toISOString() : null,
      emailSentAtIso: created.emailSentAt
        ? created.emailSentAt.toISOString()
        : null,
      createdAtIso: created.createdAt.toISOString(),
    };
  }

  const state = getLocalDevState();
  const record: LocalNotificationRecord = {
    id: randomUUID(),
    userId: params.userId,
    type: params.type,
    title: safeTitle,
    body: safeBody,
    href: safeHref,
    borrowRequestId: params.borrowRequestId ?? null,
    isRead: false,
    readAt: null,
    emailSentAt,
    createdAt: new Date(),
  };

  state.notifications.set(record.id, record);
  return mapNotificationRecordToView(record);
}

export async function getUnreadNotificationCount(
  userId: string,
): Promise<number> {
  if (isDatabaseConfigured()) {
    return prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    });
  }

  const state = getLocalDevState();
  let count = 0;
  for (const notif of state.notifications.values()) {
    if (notif.userId === userId && !notif.isRead) {
      count += 1;
    }
  }
  return count;
}

export async function listNotificationsForUser(
  userId: string,
  options: {
    limit?: number;
    cursorCreatedAt?: string;
    cursorId?: string;
  } = {},
): Promise<NotificationsFeedResult> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);

  if (isDatabaseConfigured()) {
    const cursorDate = options.cursorCreatedAt
      ? new Date(options.cursorCreatedAt)
      : null;

    const [rows, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: {
          userId,
          ...(cursorDate && options.cursorId
            ? {
                OR: [
                  { createdAt: { lt: cursorDate } },
                  {
                    createdAt: cursorDate,
                    id: { lt: options.cursorId },
                  },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
      }),
      prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const last = sliced[sliced.length - 1];

    return {
      notifications: sliced.map((row) => ({
        id: row.id,
        userId: row.userId,
        type: row.type,
        title: row.title,
        body: row.body,
        href: row.href,
        borrowRequestId: row.borrowRequestId,
        isRead: row.isRead,
        readAtIso: row.readAt ? row.readAt.toISOString() : null,
        emailSentAtIso: row.emailSentAt ? row.emailSentAt.toISOString() : null,
        createdAtIso: row.createdAt.toISOString(),
      })),
      unreadCount,
      hasMore,
      nextCursor:
        hasMore && last
          ? { createdAt: last.createdAt.toISOString(), id: last.id }
          : null,
    };
  }

  const state = getLocalDevState();
  const allForUser = Array.from(state.notifications.values())
    .filter((n) => n.userId === userId)
    .sort((a, b) => {
      const diff = b.createdAt.getTime() - a.createdAt.getTime();
      if (diff !== 0) return diff;
      return b.id.localeCompare(a.id);
    });

  const unreadCount = allForUser.filter((n) => !n.isRead).length;

  let filtered = allForUser;
  if (options.cursorCreatedAt && options.cursorId) {
    const cursorTs = new Date(options.cursorCreatedAt).getTime();
    filtered = allForUser.filter((n) => {
      const ts = n.createdAt.getTime();
      if (ts < cursorTs) return true;
      if (ts === cursorTs && n.id.localeCompare(options.cursorId!) < 0) {
        return true;
      }
      return false;
    });
  }

  const hasMore = filtered.length > limit;
  const sliced = hasMore ? filtered.slice(0, limit) : filtered;
  const last = sliced[sliced.length - 1];

  return {
    notifications: sliced.map(mapNotificationRecordToView),
    unreadCount,
    hasMore,
    nextCursor:
      hasMore && last
        ? { createdAt: last.createdAt.toISOString(), id: last.id }
        : null,
  };
}

export async function markNotificationAsRead(
  userId: string,
  notificationId: string,
): Promise<{ ok: boolean; unreadCount: number; message?: string }> {
  const now = new Date();

  if (isDatabaseConfigured()) {
    const updated = await prisma.notification.updateMany({
      where: {
        id: notificationId,
        userId,
      },
      data: {
        isRead: true,
        readAt: now,
      },
    });

    if (updated.count === 0) {
      return {
        ok: false,
        unreadCount: await getUnreadNotificationCount(userId),
        message: "Bildirim bulunamadı veya bu bildirime erişim yetkiniz yok.",
      };
    }

    return {
      ok: true,
      unreadCount: await getUnreadNotificationCount(userId),
    };
  }

  const state = getLocalDevState();
  const record = state.notifications.get(notificationId);
  if (!record || record.userId !== userId) {
    return {
      ok: false,
      unreadCount: await getUnreadNotificationCount(userId),
      message: "Bildirim bulunamadı veya bu bildirime erişim yetkiniz yok.",
    };
  }

  record.isRead = true;
  record.readAt = now;

  return {
    ok: true,
    unreadCount: await getUnreadNotificationCount(userId),
  };
}

export async function markAllNotificationsAsRead(
  userId: string,
): Promise<{ ok: boolean; updatedCount: number; unreadCount: number }> {
  const now = new Date();

  if (isDatabaseConfigured()) {
    const res = await prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: now,
      },
    });

    return {
      ok: true,
      updatedCount: res.count,
      unreadCount: 0,
    };
  }

  const state = getLocalDevState();
  let updatedCount = 0;
  for (const record of state.notifications.values()) {
    if (record.userId === userId && !record.isRead) {
      record.isRead = true;
      record.readAt = now;
      updatedCount += 1;
    }
  }

  return {
    ok: true,
    updatedCount,
    unreadCount: 0,
  };
}

/**
 * 24 saat içinde iade tarihi yaklaşan veya gecikmiş `HANDED_OVER` / `OVERDUE`
 * paylaşımlar için mükerrer olmayacak şekilde uygulama içi + e-posta iade hatırlatması gönderir.
 */
export async function dispatchDueReturnReminders(
  now = new Date(),
): Promise<{ remindersSent: number; requestIds: string[] }> {
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const sentRequestIds: string[] = [];

  if (isDatabaseConfigured()) {
    const dueRequests = await prisma.borrowRequest.findMany({
      where: {
        status: { in: ["HANDED_OVER", "OVERDUE"] },
        endDate: { lte: horizon },
      },
      include: {
        item: { select: { title: true } },
        borrower: { select: { id: true, email: true, displayName: true } },
        lender: { select: { displayName: true } },
      },
    });

    for (const req of dueRequests) {
      const existingReminder = await prisma.notification.findFirst({
        where: {
          borrowRequestId: req.id,
          userId: req.borrowerId,
          type: "RETURN_REMINDER",
        },
        select: { id: true },
      });

      if (existingReminder) {
        continue;
      }

      const endDateLabel = formatTurkishDateShort(req.endDate.toISOString());
      await createNotification({
        userId: req.borrower.id,
        type: "RETURN_REMINDER",
        title: `İade hatırlatması: ${req.item.title}`,
        body: `"${req.item.title}" eşyasının iade tarihi (${endDateLabel}) yaklaşıyor. ${req.lender.displayName} ile sohbetten teslim saatini planlayın.`,
        href: `/mesajlar/${req.id}`,
        borrowRequestId: req.id,
        emailContext: {
          to: req.borrower.email,
          recipientDisplayName: req.borrower.displayName,
          eventType: "RETURN_REMINDER",
          itemTitle: req.item.title,
          counterpartDisplayName: req.lender.displayName,
          startDateLabel: formatTurkishDateShort(req.startDate.toISOString()),
          endDateLabel,
        },
      });
      sentRequestIds.push(req.id);
    }

    return { remindersSent: sentRequestIds.length, requestIds: sentRequestIds };
  }

  const state = getLocalDevState();
  for (const req of state.borrowRequests.values()) {
    if (req.status !== "HANDED_OVER" && req.status !== "OVERDUE") {
      continue;
    }
    if (req.endDate.getTime() > horizon.getTime()) {
      continue;
    }

    const alreadyReminded = Array.from(state.notifications.values()).some(
      (n) =>
        n.borrowRequestId === req.id &&
        n.userId === req.borrowerId &&
        n.type === "RETURN_REMINDER",
    );
    if (alreadyReminded) {
      continue;
    }

    const item = state.items.get(req.itemId);
    const borrower = state.users.get(req.borrowerId);
    const lender = state.users.get(req.lenderId);
    if (!item || !borrower || !lender) {
      continue;
    }

    const endDateLabel = formatTurkishDateShort(req.endDate.toISOString());
    await createNotification({
      userId: borrower.id,
      type: "RETURN_REMINDER",
      title: `İade hatırlatması: ${item.title}`,
      body: `"${item.title}" eşyasının iade tarihi (${endDateLabel}) yaklaşıyor. ${lender.displayName} ile sohbetten teslim saatini planlayın.`,
      href: `/mesajlar/${req.id}`,
      borrowRequestId: req.id,
      emailContext: {
        to: borrower.email,
        recipientDisplayName: borrower.displayName,
        eventType: "RETURN_REMINDER",
        itemTitle: item.title,
        counterpartDisplayName: lender.displayName,
        startDateLabel: formatTurkishDateShort(req.startDate.toISOString()),
        endDateLabel,
      },
    });
    sentRequestIds.push(req.id);
  }

  return { remindersSent: sentRequestIds.length, requestIds: sentRequestIds };
}
