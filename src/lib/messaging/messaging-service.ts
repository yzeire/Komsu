import "server-only";
import { randomUUID } from "node:crypto";
import {
  getLocalDevState,
  type LocalMessageRecord,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import {
  isDuplicateSpamMessage,
  sanitizeChatMessageContent,
} from "@/lib/messaging/message-sanitizer";
import { createNotification } from "@/lib/notifications/notification-service";
import { prisma } from "@/lib/prisma";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type { BorrowRequestStatusValue } from "@/lib/validations/enums";

export interface ChatMessageView {
  id: string;
  borrowRequestId: string;
  senderId: string;
  senderDisplayName: string;
  content: string;
  isSystemMessage: boolean;
  readAtIso: string | null;
  createdAtIso: string;
}

export interface ChatThreadSummaryView {
  borrowRequestId: string;
  itemId: string;
  itemTitle: string;
  requestStatus: BorrowRequestStatusValue;
  role: "LENDER" | "BORROWER";
  counterpartId: string;
  counterpartDisplayName: string;
  counterpartNeighborhood: string | null;
  startDateIso: string;
  endDateIso: string;
  unreadCount: number;
  lastMessage: {
    id: string;
    senderId: string;
    content: string;
    isSystemMessage: boolean;
    createdAtIso: string;
  } | null;
  updatedAtIso: string;
}

export interface ChatMessagesPageResult {
  ok: boolean;
  message?: string;
  messages: ChatMessageView[];
  hasMore: boolean;
  nextCursor: { createdAt: string; id: string } | null;
}

export interface ChatThreadDetailsResult {
  ok: boolean;
  message?: string;
  thread?: ChatThreadSummaryView;
  messages: ChatMessageView[];
  hasMore: boolean;
  nextCursor: { createdAt: string; id: string } | null;
}

export interface SendMessageServiceResult {
  ok: boolean;
  message: string;
  chatMessage?: ChatMessageView;
}

export async function listChatThreadsForUser(
  userId: string,
): Promise<ChatThreadSummaryView[]> {
  if (isDatabaseConfigured()) {
    const requests = await prisma.borrowRequest.findMany({
      where: {
        OR: [{ borrowerId: userId }, { lenderId: userId }],
      },
      include: {
        item: { select: { id: true, title: true } },
        borrower: {
          select: { id: true, displayName: true, neighborhoodName: true },
        },
        lender: {
          select: { id: true, displayName: true, neighborhoodName: true },
        },
        messages: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    const unreadGroups = await prisma.message.groupBy({
      by: ["borrowRequestId"],
      where: {
        borrowRequestId: { in: requests.map((r) => r.id) },
        senderId: { not: userId },
        readAt: null,
      },
      _count: { _all: true },
    });

    const unreadByRequest = new Map<string, number>();
    for (const grp of unreadGroups) {
      unreadByRequest.set(grp.borrowRequestId, grp._count._all);
    }

    const summaries: ChatThreadSummaryView[] = requests.map((req) => {
      const isLender = req.lenderId === userId;
      const counterpart = isLender ? req.borrower : req.lender;
      const last = req.messages[0] ?? null;

      return {
        borrowRequestId: req.id,
        itemId: req.item.id,
        itemTitle: req.item.title,
        requestStatus: req.status,
        role: isLender ? "LENDER" : "BORROWER",
        counterpartId: counterpart.id,
        counterpartDisplayName: counterpart.displayName,
        counterpartNeighborhood: counterpart.neighborhoodName,
        startDateIso: req.startDate.toISOString(),
        endDateIso: req.endDate.toISOString(),
        unreadCount: unreadByRequest.get(req.id) ?? 0,
        lastMessage: last
          ? {
              id: last.id,
              senderId: last.senderId,
              content: last.content,
              isSystemMessage: last.isSystemMessage,
              createdAtIso: last.createdAt.toISOString(),
            }
          : null,
        updatedAtIso: (last?.createdAt ?? req.updatedAt).toISOString(),
      };
    });

    return summaries.sort(
      (a, b) =>
        new Date(b.updatedAtIso).getTime() - new Date(a.updatedAtIso).getTime(),
    );
  }

  const state = getLocalDevState();
  const allMessages = Array.from(state.messages.values());
  const summaries: ChatThreadSummaryView[] = [];

  for (const req of state.borrowRequests.values()) {
    const isLender = req.lenderId === userId;
    const isBorrower = req.borrowerId === userId;
    if (!isLender && !isBorrower) {
      continue;
    }

    const item = state.items.get(req.itemId);
    const counterpart = state.users.get(
      isLender ? req.borrowerId : req.lenderId,
    );
    if (!item || !counterpart) {
      continue;
    }

    const threadMessages = allMessages
      .filter((m) => m.borrowRequestId === req.id)
      .sort((a, b) => {
        const diff = b.createdAt.getTime() - a.createdAt.getTime();
        if (diff !== 0) return diff;
        return b.id.localeCompare(a.id);
      });

    const unreadCount = threadMessages.filter(
      (m) => m.senderId !== userId && m.readAt === null,
    ).length;
    const last = threadMessages[0] ?? null;

    summaries.push({
      borrowRequestId: req.id,
      itemId: item.id,
      itemTitle: item.title,
      requestStatus: req.status,
      role: isLender ? "LENDER" : "BORROWER",
      counterpartId: counterpart.id,
      counterpartDisplayName: counterpart.displayName,
      counterpartNeighborhood: counterpart.neighborhoodName,
      startDateIso: req.startDate.toISOString(),
      endDateIso: req.endDate.toISOString(),
      unreadCount,
      lastMessage: last
        ? {
            id: last.id,
            senderId: last.senderId,
            content: last.content,
            isSystemMessage: last.isSystemMessage,
            createdAtIso: last.createdAt.toISOString(),
          }
        : null,
      updatedAtIso: (last?.createdAt ?? req.updatedAt).toISOString(),
    });
  }

  return summaries.sort(
    (a, b) =>
      new Date(b.updatedAtIso).getTime() - new Date(a.updatedAtIso).getTime(),
  );
}

export async function listThreadMessagesPage(
  userId: string,
  borrowRequestId: string,
  options: {
    limit?: number;
    cursorCreatedAt?: string;
    cursorId?: string;
  } = {},
): Promise<ChatMessagesPageResult> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 50);

  if (isDatabaseConfigured()) {
    const req = await prisma.borrowRequest.findUnique({
      where: { id: borrowRequestId },
      select: { borrowerId: true, lenderId: true },
    });

    if (!req || (req.borrowerId !== userId && req.lenderId !== userId)) {
      return {
        ok: false,
        message: "Bu sohbet odasına erişim yetkiniz bulunmuyor.",
        messages: [],
        hasMore: false,
        nextCursor: null,
      };
    }

    const cursorDate = options.cursorCreatedAt
      ? new Date(options.cursorCreatedAt)
      : null;

    const rows = await prisma.message.findMany({
      where: {
        borrowRequestId,
        ...(cursorDate && options.cursorId
          ? {
              OR: [
                { createdAt: { lt: cursorDate } },
                { createdAt: cursorDate, id: { lt: options.cursorId } },
              ],
            }
          : {}),
      },
      include: {
        sender: { select: { displayName: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
    });

    const hasMore = rows.length > limit;
    const pageDesc = hasMore ? rows.slice(0, limit) : rows;
    const oldestInPage = pageDesc[pageDesc.length - 1];
    const chronological = [...pageDesc].reverse();

    return {
      ok: true,
      messages: chronological.map((m) => ({
        id: m.id,
        borrowRequestId: m.borrowRequestId,
        senderId: m.senderId,
        senderDisplayName: m.sender.displayName,
        content: m.content,
        isSystemMessage: m.isSystemMessage,
        readAtIso: m.readAt ? m.readAt.toISOString() : null,
        createdAtIso: m.createdAt.toISOString(),
      })),
      hasMore,
      nextCursor:
        hasMore && oldestInPage
          ? {
              createdAt: oldestInPage.createdAt.toISOString(),
              id: oldestInPage.id,
            }
          : null,
    };
  }

  const state = getLocalDevState();
  const req = state.borrowRequests.get(borrowRequestId);
  if (!req || (req.borrowerId !== userId && req.lenderId !== userId)) {
    return {
      ok: false,
      message: "Bu sohbet odasına erişim yetkiniz bulunmuyor.",
      messages: [],
      hasMore: false,
      nextCursor: null,
    };
  }

  let descending = Array.from(state.messages.values())
    .filter((m) => m.borrowRequestId === borrowRequestId)
    .sort((a, b) => {
      const diff = b.createdAt.getTime() - a.createdAt.getTime();
      if (diff !== 0) return diff;
      return b.id.localeCompare(a.id);
    });

  if (options.cursorCreatedAt && options.cursorId) {
    const cursorTs = new Date(options.cursorCreatedAt).getTime();
    descending = descending.filter((m) => {
      const ts = m.createdAt.getTime();
      if (ts < cursorTs) return true;
      if (ts === cursorTs && m.id.localeCompare(options.cursorId!) < 0) {
        return true;
      }
      return false;
    });
  }

  const hasMore = descending.length > limit;
  const pageDesc = hasMore ? descending.slice(0, limit) : descending;
  const oldestInPage = pageDesc[pageDesc.length - 1];
  const chronological = [...pageDesc].reverse();

  return {
    ok: true,
    messages: chronological.map((m) => {
      const sender = state.users.get(m.senderId);
      return {
        id: m.id,
        borrowRequestId: m.borrowRequestId,
        senderId: m.senderId,
        senderDisplayName: sender?.displayName ?? "Komşu",
        content: m.content,
        isSystemMessage: m.isSystemMessage,
        readAtIso: m.readAt ? m.readAt.toISOString() : null,
        createdAtIso: m.createdAt.toISOString(),
      };
    }),
    hasMore,
    nextCursor:
      hasMore && oldestInPage
        ? {
            createdAt: oldestInPage.createdAt.toISOString(),
            id: oldestInPage.id,
          }
        : null,
  };
}

export async function getChatThreadDetails(
  userId: string,
  borrowRequestId: string,
  limit = 20,
): Promise<ChatThreadDetailsResult> {
  const threads = await listChatThreadsForUser(userId);
  const thread = threads.find((t) => t.borrowRequestId === borrowRequestId);
  if (!thread) {
    return {
      ok: false,
      message: "Bu sohbet odası bulunamadı veya erişim yetkiniz yok.",
      messages: [],
      hasMore: false,
      nextCursor: null,
    };
  }

  const page = await listThreadMessagesPage(userId, borrowRequestId, { limit });
  if (!page.ok) {
    return {
      ok: false,
      message: page.message,
      messages: [],
      hasMore: false,
      nextCursor: null,
    };
  }

  return {
    ok: true,
    thread,
    messages: page.messages,
    hasMore: page.hasMore,
    nextCursor: page.nextCursor,
  };
}

export async function sendThreadMessage(params: {
  sessionUser: Pick<AuthenticatedSessionUser, "id" | "displayName">;
  borrowRequestId: string;
  content: string;
  isSystemMessage?: boolean;
}): Promise<SendMessageServiceResult> {
  const {
    sessionUser,
    borrowRequestId,
    content,
    isSystemMessage = false,
  } = params;

  const sanitized = sanitizeChatMessageContent(content);
  if (sanitized.isEmptyAfterSanitize) {
    return {
      ok: false,
      message:
        "Mesajınız güvenli metin içermiyor veya boş. Lütfen geçerli bir mesaj yazın.",
    };
  }

  if (isDatabaseConfigured()) {
    const req = await prisma.borrowRequest.findUnique({
      where: { id: borrowRequestId },
      include: {
        item: { select: { title: true } },
      },
    });

    if (
      !req ||
      (req.borrowerId !== sessionUser.id && req.lenderId !== sessionUser.id)
    ) {
      return {
        ok: false,
        message: "Yalnızca ilgili paylaşım talebinin tarafları mesaj gönderebilir.",
      };
    }

    if (!isSystemMessage) {
      const lastSent = await prisma.message.findFirst({
        where: {
          borrowRequestId,
          senderId: sessionUser.id,
          isSystemMessage: false,
        },
        orderBy: { createdAt: "desc" },
        select: { content: true, createdAt: true },
      });

      if (
        isDuplicateSpamMessage({
          lastMessageContent: lastSent?.content ?? null,
          lastMessageCreatedAt: lastSent?.createdAt ?? null,
          nextContent: sanitized.cleanContent,
        })
      ) {
        return {
          ok: false,
          message:
            "Aynı mesajı art arda çok hızlı gönderdiniz. Lütfen birkaç saniye bekleyin.",
        };
      }
    }

    const created = await prisma.message.create({
      data: {
        borrowRequestId,
        senderId: sessionUser.id,
        content: sanitized.cleanContent,
        isSystemMessage,
      },
      include: {
        sender: { select: { displayName: true } },
      },
    });

    const recipientId =
      req.borrowerId === sessionUser.id ? req.lenderId : req.borrowerId;

    if (!isSystemMessage) {
      await createNotification({
        userId: recipientId,
        type: "NEW_MESSAGE",
        title: `${sessionUser.displayName} size mesaj gönderdi`,
        body:
          sanitized.cleanContent.length > 140
            ? `${sanitized.cleanContent.slice(0, 139)}…`
            : sanitized.cleanContent,
        href: `/mesajlar/${borrowRequestId}`,
        borrowRequestId,
      });
    }

    return {
      ok: true,
      message: "Mesaj gönderildi.",
      chatMessage: {
        id: created.id,
        borrowRequestId: created.borrowRequestId,
        senderId: created.senderId,
        senderDisplayName: created.sender.displayName,
        content: created.content,
        isSystemMessage: created.isSystemMessage,
        readAtIso: null,
        createdAtIso: created.createdAt.toISOString(),
      },
    };
  }

  const state = getLocalDevState();
  const req = state.borrowRequests.get(borrowRequestId);
  if (
    !req ||
    (req.borrowerId !== sessionUser.id && req.lenderId !== sessionUser.id)
  ) {
    return {
      ok: false,
      message: "Yalnızca ilgili paylaşım talebinin tarafları mesaj gönderebilir.",
    };
  }

  if (!isSystemMessage) {
    const lastSent = Array.from(state.messages.values())
      .filter(
        (m) =>
          m.borrowRequestId === borrowRequestId &&
          m.senderId === sessionUser.id &&
          !m.isSystemMessage,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];

    if (
      isDuplicateSpamMessage({
        lastMessageContent: lastSent?.content ?? null,
        lastMessageCreatedAt: lastSent?.createdAt ?? null,
        nextContent: sanitized.cleanContent,
      })
    ) {
      return {
        ok: false,
        message:
          "Aynı mesajı art arda çok hızlı gönderdiniz. Lütfen birkaç saniye bekleyin.",
      };
    }
  }

  const now = new Date();
  const record: LocalMessageRecord = {
    id: randomUUID(),
    borrowRequestId,
    senderId: sessionUser.id,
    content: sanitized.cleanContent,
    isSystemMessage,
    readAt: null,
    createdAt: now,
  };
  state.messages.set(record.id, record);
  req.updatedAt = now;

  const recipientId =
    req.borrowerId === sessionUser.id ? req.lenderId : req.borrowerId;

  if (!isSystemMessage) {
    await createNotification({
      userId: recipientId,
      type: "NEW_MESSAGE",
      title: `${sessionUser.displayName} size mesaj gönderdi`,
      body:
        sanitized.cleanContent.length > 140
          ? `${sanitized.cleanContent.slice(0, 139)}…`
          : sanitized.cleanContent,
      href: `/mesajlar/${borrowRequestId}`,
      borrowRequestId,
    });
  }

  return {
    ok: true,
    message: "Mesaj gönderildi.",
    chatMessage: {
      id: record.id,
      borrowRequestId: record.borrowRequestId,
      senderId: record.senderId,
      senderDisplayName: sessionUser.displayName,
      content: record.content,
      isSystemMessage: record.isSystemMessage,
      readAtIso: null,
      createdAtIso: record.createdAt.toISOString(),
    },
  };
}

export async function markThreadMessagesAsRead(
  userId: string,
  borrowRequestId: string,
): Promise<{
  ok: boolean;
  updatedCount: number;
  readAtIso: string | null;
  message?: string;
}> {
  const now = new Date();

  if (isDatabaseConfigured()) {
    const req = await prisma.borrowRequest.findUnique({
      where: { id: borrowRequestId },
      select: { borrowerId: true, lenderId: true },
    });

    if (!req || (req.borrowerId !== userId && req.lenderId !== userId)) {
      return {
        ok: false,
        updatedCount: 0,
        readAtIso: null,
        message: "Bu sohbet odasına erişim yetkiniz bulunmuyor.",
      };
    }

    const res = await prisma.message.updateMany({
      where: {
        borrowRequestId,
        senderId: { not: userId },
        readAt: null,
      },
      data: {
        readAt: now,
      },
    });

    await prisma.notification.updateMany({
      where: {
        userId,
        borrowRequestId,
        type: "NEW_MESSAGE",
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
      readAtIso: now.toISOString(),
    };
  }

  const state = getLocalDevState();
  const req = state.borrowRequests.get(borrowRequestId);
  if (!req || (req.borrowerId !== userId && req.lenderId !== userId)) {
    return {
      ok: false,
      updatedCount: 0,
      readAtIso: null,
      message: "Bu sohbet odasına erişim yetkiniz bulunmuyor.",
    };
  }

  let updatedCount = 0;
  for (const m of state.messages.values()) {
    if (
      m.borrowRequestId === borrowRequestId &&
      m.senderId !== userId &&
      m.readAt === null
    ) {
      m.readAt = now;
      updatedCount += 1;
    }
  }

  for (const notif of state.notifications.values()) {
    if (
      notif.userId === userId &&
      notif.borrowRequestId === borrowRequestId &&
      notif.type === "NEW_MESSAGE" &&
      !notif.isRead
    ) {
      notif.isRead = true;
      notif.readAt = now;
    }
  }

  return {
    ok: true,
    updatedCount,
    readAtIso: now.toISOString(),
  };
}

export async function getTotalUnreadMessagesCount(
  userId: string,
): Promise<number> {
  if (isDatabaseConfigured()) {
    return prisma.message.count({
      where: {
        senderId: { not: userId },
        readAt: null,
        borrowRequest: {
          OR: [{ borrowerId: userId }, { lenderId: userId }],
        },
      },
    });
  }

  const state = getLocalDevState();
  const userRequestIds = new Set<string>();
  for (const req of state.borrowRequests.values()) {
    if (req.borrowerId === userId || req.lenderId === userId) {
      userRequestIds.add(req.id);
    }
  }

  let count = 0;
  for (const msg of state.messages.values()) {
    if (
      userRequestIds.has(msg.borrowRequestId) &&
      msg.senderId !== userId &&
      msg.readAt === null
    ) {
      count += 1;
    }
  }
  return count;
}
