import "server-only";
import { randomUUID } from "node:crypto";
import {
  getLocalDevState,
  type LocalReportRecord,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import { sanitizeChatMessageContent } from "@/lib/messaging/message-sanitizer";
import { createNotification } from "@/lib/notifications/notification-service";
import { prisma } from "@/lib/prisma";
import { ensureUserProfileProvisioned } from "@/lib/profile/profile-service";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type {
  ItemStatusValue,
  ReportReasonValue,
  ReportStatusValue,
} from "@/lib/validations/enums";
import type {
  ModerateReportUpdateInput,
  SubmitReportActionInput,
} from "@/lib/validations/moderation";

export type ReportTargetType = "ITEM" | "USER" | "MESSAGE" | "BORROW_REQUEST";

export interface ModerationReportView {
  id: string;
  targetType: ReportTargetType;
  reporterId: string;
  reporterDisplayName: string;
  reportedUserId: string | null;
  reportedUserDisplayName: string | null;
  reportedItemId: string | null;
  reportedItemTitle: string | null;
  reportedItemStatus: ItemStatusValue | null;
  borrowRequestId: string | null;
  reportedMessageId: string | null;
  reportedMessageExcerpt: string | null;
  reason: ReportReasonValue;
  details: string;
  status: ReportStatusValue;
  resolutionNote: string | null;
  resolvedByDisplayName: string | null;
  resolvedAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ModerationQueueSummary {
  total: number;
  open: number;
  inReview: number;
  resolved: number;
  dismissed: number;
}

export type SubmitReportResult =
  | {
      ok: true;
      reportId: string;
      status: ReportStatusValue;
      message: string;
    }
  | {
      ok: false;
      code:
        | "SELF_REPORT_FORBIDDEN"
        | "TARGET_NOT_FOUND"
        | "FORBIDDEN_TARGET"
        | "DUPLICATE_OPEN_REPORT"
        | "INVALID_DETAILS";
      message: string;
    };

export type ModerationListResult =
  | {
      ok: true;
      reports: ModerationReportView[];
      summary: ModerationQueueSummary;
    }
  | {
      ok: false;
      code: "FORBIDDEN";
      message: string;
    };

export type ModerateReportResult =
  | {
      ok: true;
      report: ModerationReportView;
      archivedItem: boolean;
      message: string;
    }
  | {
      ok: false;
      code: "FORBIDDEN" | "NOT_FOUND";
      message: string;
    };

function resolveTargetType(record: {
  reportedMessageId: string | null;
  reportedItemId: string | null;
  borrowRequestId: string | null;
  reportedUserId: string | null;
}): ReportTargetType {
  if (record.reportedMessageId) return "MESSAGE";
  if (record.reportedItemId) return "ITEM";
  if (record.borrowRequestId) return "BORROW_REQUEST";
  return "USER";
}

/**
 * Sunucu tarafında moderatör yetkisi doğrular.
 * `MODERATOR_EMAILS` env listesi veya veritabanındaki `users.is_moderator` sütunu kullanılır;
 * istemciden gelen hiçbir rol bilgisine güvenilmez (OWASP A01).
 */
export async function isSessionUserModerator(
  sessionUser: AuthenticatedSessionUser | null,
): Promise<boolean> {
  if (!sessionUser) {
    return false;
  }

  const configuredEmails = (process.env.MODERATOR_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (configuredEmails.includes(sessionUser.email.trim().toLowerCase())) {
    return true;
  }

  if (isDatabaseConfigured()) {
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { isModerator: true, isActive: true },
    });
    return Boolean(user?.isActive && user.isModerator);
  }

  const localUser = getLocalDevState().users.get(sessionUser.id);
  return Boolean(localUser?.isModerator);
}

/**
 * Uygunsuz ilan, kullanıcı, mesaj veya paylaşım talebi için güvenlik raporu oluşturur.
 */
export async function submitReport(params: {
  sessionUser: AuthenticatedSessionUser;
  input: SubmitReportActionInput;
}): Promise<SubmitReportResult> {
  const { sessionUser, input } = params;
  await ensureUserProfileProvisioned(sessionUser);

  const sanitized = sanitizeChatMessageContent(input.details);
  const cleanDetails = sanitized.cleanContent.slice(0, 1500);
  if (cleanDetails.length < 15) {
    return {
      ok: false,
      code: "INVALID_DETAILS",
      message:
        "Lütfen geçerli metin içeren en az 15 karakterlik bir bildirim açıklaması yazın.",
    };
  }

  if (input.reportedUserId && input.reportedUserId === sessionUser.id) {
    return {
      ok: false,
      code: "SELF_REPORT_FORBIDDEN",
      message: "Kendi hesabınızı raporlayamazsınız.",
    };
  }

  if (isDatabaseConfigured()) {
    let resolvedUserId = input.reportedUserId ?? null;
    let resolvedBorrowRequestId = input.borrowRequestId ?? null;

    if (input.reportedItemId) {
      const item = await prisma.item.findUnique({
        where: { id: input.reportedItemId },
        select: { id: true, ownerId: true },
      });
      if (!item) {
        return {
          ok: false,
          code: "TARGET_NOT_FOUND",
          message: "Raporlamak istediğiniz ilan bulunamadı.",
        };
      }
      if (item.ownerId === sessionUser.id) {
        return {
          ok: false,
          code: "SELF_REPORT_FORBIDDEN",
          message: "Kendi ilanınızı raporlayamazsınız.",
        };
      }
      if (!resolvedUserId) {
        resolvedUserId = item.ownerId;
      }
    }

    if (input.reportedMessageId) {
      const msg = await prisma.message.findUnique({
        where: { id: input.reportedMessageId },
        select: {
          id: true,
          senderId: true,
          borrowRequestId: true,
          borrowRequest: {
            select: { borrowerId: true, lenderId: true },
          },
        },
      });
      if (!msg) {
        return {
          ok: false,
          code: "TARGET_NOT_FOUND",
          message: "Raporlamak istediğiniz mesaj bulunamadı.",
        };
      }
      const isParticipant =
        msg.borrowRequest.borrowerId === sessionUser.id ||
        msg.borrowRequest.lenderId === sessionUser.id;
      if (!isParticipant) {
        return {
          ok: false,
          code: "FORBIDDEN_TARGET",
          message: "Yalnızca taraf olduğunuz sohbetlerdeki mesajları raporlayabilirsiniz.",
        };
      }
      if (msg.senderId === sessionUser.id) {
        return {
          ok: false,
          code: "SELF_REPORT_FORBIDDEN",
          message: "Kendi gönderdiğiniz mesajı raporlayamazsınız.",
        };
      }
      resolvedUserId = msg.senderId;
      resolvedBorrowRequestId = msg.borrowRequestId;
    }

    if (resolvedBorrowRequestId && !input.reportedMessageId) {
      const br = await prisma.borrowRequest.findUnique({
        where: { id: resolvedBorrowRequestId },
        select: { borrowerId: true, lenderId: true },
      });
      if (!br) {
        return {
          ok: false,
          code: "TARGET_NOT_FOUND",
          message: "İlgili paylaşım talebi bulunamadı.",
        };
      }
      if (br.borrowerId !== sessionUser.id && br.lenderId !== sessionUser.id) {
        return {
          ok: false,
          code: "FORBIDDEN_TARGET",
          message: "Yalnızca taraf olduğunuz paylaşım taleplerini raporlayabilirsiniz.",
        };
      }
      if (!resolvedUserId) {
        resolvedUserId =
          br.borrowerId === sessionUser.id ? br.lenderId : br.borrowerId;
      }
    }

    // Mükerrer açık rapor koruması
    const duplicate = await prisma.report.findFirst({
      where: {
        reporterId: sessionUser.id,
        status: { in: ["OPEN", "IN_REVIEW"] },
        ...(input.reportedItemId
          ? { reportedItemId: input.reportedItemId }
          : input.reportedMessageId
            ? { reportedMessageId: input.reportedMessageId }
            : resolvedBorrowRequestId
              ? { borrowRequestId: resolvedBorrowRequestId }
              : { reportedUserId: resolvedUserId }),
      },
      select: { id: true },
    });

    if (duplicate) {
      return {
        ok: false,
        code: "DUPLICATE_OPEN_REPORT",
        message:
          "Bu içerik için incelemede olan bir bildiriminiz zaten bulunuyor.",
      };
    }

    const created = await prisma.report.create({
      data: {
        reporterId: sessionUser.id,
        reportedUserId: resolvedUserId,
        reportedItemId: input.reportedItemId ?? null,
        borrowRequestId: resolvedBorrowRequestId,
        reportedMessageId: input.reportedMessageId ?? null,
        reason: input.reason,
        details: cleanDetails,
        status: "OPEN",
      },
      select: { id: true, status: true },
    });

    return {
      ok: true,
      reportId: created.id,
      status: created.status,
      message:
        "Güvenlik bildiriminiz alındı ve moderasyon sırasına eklendi. Topluluğu koruduğunuz için teşekkürler.",
    };
  }

  // Local dev fallback store
  const state = getLocalDevState();
  let resolvedUserId = input.reportedUserId ?? null;
  let resolvedBorrowRequestId = input.borrowRequestId ?? null;

  if (input.reportedItemId) {
    const item = state.items.get(input.reportedItemId);
    if (!item) {
      return {
        ok: false,
        code: "TARGET_NOT_FOUND",
        message: "Raporlamak istediğiniz ilan bulunamadı.",
      };
    }
    if (item.ownerId === sessionUser.id) {
      return {
        ok: false,
        code: "SELF_REPORT_FORBIDDEN",
        message: "Kendi ilanınızı raporlayamazsınız.",
      };
    }
    if (!resolvedUserId) {
      resolvedUserId = item.ownerId;
    }
  }

  if (input.reportedMessageId) {
    const msg = state.messages.get(input.reportedMessageId);
    if (!msg) {
      return {
        ok: false,
        code: "TARGET_NOT_FOUND",
        message: "Raporlamak istediğiniz mesaj bulunamadı.",
      };
    }
    const br = state.borrowRequests.get(msg.borrowRequestId);
    if (
      !br ||
      (br.borrowerId !== sessionUser.id && br.lenderId !== sessionUser.id)
    ) {
      return {
        ok: false,
        code: "FORBIDDEN_TARGET",
        message:
          "Yalnızca taraf olduğunuz sohbetlerdeki mesajları raporlayabilirsiniz.",
      };
    }
    if (msg.senderId === sessionUser.id) {
      return {
        ok: false,
        code: "SELF_REPORT_FORBIDDEN",
        message: "Kendi gönderdiğiniz mesajı raporlayamazsınız.",
      };
    }
    resolvedUserId = msg.senderId;
    resolvedBorrowRequestId = msg.borrowRequestId;
  }

  if (resolvedBorrowRequestId && !input.reportedMessageId) {
    const br = state.borrowRequests.get(resolvedBorrowRequestId);
    if (!br) {
      return {
        ok: false,
        code: "TARGET_NOT_FOUND",
        message: "İlgili paylaşım talebi bulunamadı.",
      };
    }
    if (br.borrowerId !== sessionUser.id && br.lenderId !== sessionUser.id) {
      return {
        ok: false,
        code: "FORBIDDEN_TARGET",
        message:
          "Yalnızca taraf olduğunuz paylaşım taleplerini raporlayabilirsiniz.",
      };
    }
    if (!resolvedUserId) {
      resolvedUserId =
        br.borrowerId === sessionUser.id ? br.lenderId : br.borrowerId;
    }
  }

  if (resolvedUserId && !state.users.has(resolvedUserId)) {
    return {
      ok: false,
      code: "TARGET_NOT_FOUND",
      message: "Raporlamak istediğiniz komşu hesabı bulunamadı.",
    };
  }

  const duplicate = Array.from(state.reports.values()).some((rep) => {
    if (
      rep.reporterId !== sessionUser.id ||
      (rep.status !== "OPEN" && rep.status !== "IN_REVIEW")
    ) {
      return false;
    }
    if (input.reportedItemId) {
      return rep.reportedItemId === input.reportedItemId;
    }
    if (input.reportedMessageId) {
      return rep.reportedMessageId === input.reportedMessageId;
    }
    if (resolvedBorrowRequestId) {
      return rep.borrowRequestId === resolvedBorrowRequestId;
    }
    return rep.reportedUserId === resolvedUserId;
  });

  if (duplicate) {
    return {
      ok: false,
      code: "DUPLICATE_OPEN_REPORT",
      message:
        "Bu içerik için incelemede olan bir bildiriminiz zaten bulunuyor.",
    };
  }

  const now = new Date();
  const reportId = randomUUID();
  const record: LocalReportRecord = {
    id: reportId,
    reporterId: sessionUser.id,
    reportedUserId: resolvedUserId,
    reportedItemId: input.reportedItemId ?? null,
    borrowRequestId: resolvedBorrowRequestId,
    reportedMessageId: input.reportedMessageId ?? null,
    reason: input.reason,
    details: cleanDetails,
    status: "OPEN",
    resolutionNote: null,
    resolvedById: null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  state.reports.set(reportId, record);

  return {
    ok: true,
    reportId,
    status: "OPEN",
    message:
      "Güvenlik bildiriminiz alındı ve moderasyon sırasına eklendi. Topluluğu koruduğunuz için teşekkürler.",
  };
}

function buildLocalReportView(record: LocalReportRecord): ModerationReportView {
  const state = getLocalDevState();
  const reporter = state.users.get(record.reporterId);
  const reportedUser = record.reportedUserId
    ? state.users.get(record.reportedUserId)
    : null;
  const reportedItem = record.reportedItemId
    ? state.items.get(record.reportedItemId)
    : null;
  const reportedMessage = record.reportedMessageId
    ? state.messages.get(record.reportedMessageId)
    : null;
  const resolvedBy = record.resolvedById
    ? state.users.get(record.resolvedById)
    : null;

  return {
    id: record.id,
    targetType: resolveTargetType(record),
    reporterId: record.reporterId,
    reporterDisplayName: reporter?.displayName ?? "Komşu",
    reportedUserId: record.reportedUserId,
    reportedUserDisplayName: reportedUser?.displayName ?? null,
    reportedItemId: record.reportedItemId,
    reportedItemTitle: reportedItem?.title ?? null,
    reportedItemStatus: reportedItem?.status ?? null,
    borrowRequestId: record.borrowRequestId,
    reportedMessageId: record.reportedMessageId,
    reportedMessageExcerpt: reportedMessage
      ? reportedMessage.content.slice(0, 180)
      : null,
    reason: record.reason,
    details: record.details,
    status: record.status,
    resolutionNote: record.resolutionNote,
    resolvedByDisplayName: resolvedBy?.displayName ?? null,
    resolvedAtIso: record.resolvedAt ? record.resolvedAt.toISOString() : null,
    createdAtIso: record.createdAt.toISOString(),
    updatedAtIso: record.updatedAt.toISOString(),
  };
}

function computeSummary(
  statuses: readonly ReportStatusValue[],
): ModerationQueueSummary {
  const summary: ModerationQueueSummary = {
    total: statuses.length,
    open: 0,
    inReview: 0,
    resolved: 0,
    dismissed: 0,
  };
  for (const st of statuses) {
    if (st === "OPEN") summary.open += 1;
    else if (st === "IN_REVIEW") summary.inReview += 1;
    else if (st === "RESOLVED") summary.resolved += 1;
    else if (st === "DISMISSED") summary.dismissed += 1;
  }
  return summary;
}

/**
 * Moderatör paneli için tüm güvenlik raporlarını listeler.
 * Moderatör olmayan kullanıcılar için kesin `FORBIDDEN` döner.
 */
export async function listModerationReports(params: {
  sessionUser: AuthenticatedSessionUser;
  statusFilter?: ReportStatusValue | "ALL";
}): Promise<ModerationListResult> {
  const isMod = await isSessionUserModerator(params.sessionUser);
  if (!isMod) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Moderasyon paneline erişim yetkiniz bulunmuyor.",
    };
  }

  const filter = params.statusFilter ?? "ALL";

  if (isDatabaseConfigured()) {
    const [allStatusRows, rows] = await Promise.all([
      prisma.report.findMany({ select: { status: true } }),
      prisma.report.findMany({
        where: filter === "ALL" ? undefined : { status: filter },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 100,
        include: {
          reporter: { select: { displayName: true } },
          reportedUser: { select: { displayName: true } },
          reportedItem: { select: { title: true, status: true } },
          reportedMessage: { select: { content: true } },
          resolvedBy: { select: { displayName: true } },
        },
      }),
    ]);

    const reports: ModerationReportView[] = rows.map((row) => ({
      id: row.id,
      targetType: resolveTargetType(row),
      reporterId: row.reporterId,
      reporterDisplayName: row.reporter.displayName,
      reportedUserId: row.reportedUserId,
      reportedUserDisplayName: row.reportedUser?.displayName ?? null,
      reportedItemId: row.reportedItemId,
      reportedItemTitle: row.reportedItem?.title ?? null,
      reportedItemStatus: row.reportedItem?.status ?? null,
      borrowRequestId: row.borrowRequestId,
      reportedMessageId: row.reportedMessageId,
      reportedMessageExcerpt: row.reportedMessage
        ? row.reportedMessage.content.slice(0, 180)
        : null,
      reason: row.reason,
      details: row.details,
      status: row.status,
      resolutionNote: row.resolutionNote,
      resolvedByDisplayName: row.resolvedBy?.displayName ?? null,
      resolvedAtIso: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      createdAtIso: row.createdAt.toISOString(),
      updatedAtIso: row.updatedAt.toISOString(),
    }));

    return {
      ok: true,
      reports,
      summary: computeSummary(allStatusRows.map((r) => r.status)),
    };
  }

  const allRecords = Array.from(getLocalDevState().reports.values()).sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );
  const filtered =
    filter === "ALL"
      ? allRecords
      : allRecords.filter((rec) => rec.status === filter);

  return {
    ok: true,
    reports: filtered.map(buildLocalReportView),
    summary: computeSummary(allRecords.map((r) => r.status)),
  };
}

/**
 * Moderatörün bir raporun durumunu güncellemesini ve gerekirse
 * şikayet edilen ilanı yayından kaldırmasını (ARCHIVED) sağlar.
 */
export async function updateModerationReport(params: {
  sessionUser: AuthenticatedSessionUser;
  input: ModerateReportUpdateInput;
}): Promise<ModerateReportResult> {
  const { sessionUser, input } = params;
  const isMod = await isSessionUserModerator(sessionUser);
  if (!isMod) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Rapor durumunu yalnızca yetkili moderatörler güncelleyebilir.",
    };
  }

  const cleanResolutionNote = input.resolutionNote
    ? sanitizeChatMessageContent(input.resolutionNote).cleanContent.slice(
        0,
        1000,
      ) || null
    : null;
  const isFinalState =
    input.status === "RESOLVED" || input.status === "DISMISSED";

  if (isDatabaseConfigured()) {
    const existing = await prisma.report.findUnique({
      where: { id: input.reportId },
      select: {
        id: true,
        reporterId: true,
        reportedItemId: true,
      },
    });
    if (!existing) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Güncellenmek istenen güvenlik raporu bulunamadı.",
      };
    }

    let archivedItem = false;
    const updated = await prisma.$transaction(async (tx) => {
      if (input.archiveReportedItem && existing.reportedItemId) {
        await tx.item.update({
          where: { id: existing.reportedItemId },
          data: { status: "ARCHIVED" },
        });
        archivedItem = true;
      }

      return tx.report.update({
        where: { id: input.reportId },
        data: {
          status: input.status,
          resolutionNote: cleanResolutionNote,
          resolvedById: sessionUser.id,
          resolvedAt: isFinalState ? new Date() : null,
        },
        include: {
          reporter: { select: { displayName: true } },
          reportedUser: { select: { displayName: true } },
          reportedItem: { select: { title: true, status: true } },
          reportedMessage: { select: { content: true } },
          resolvedBy: { select: { displayName: true } },
        },
      });
    });

    await createNotification({
      userId: existing.reporterId,
      type: "REPORT_UPDATED",
      title: "Güvenlik bildiriminiz güncellendi",
      body:
        cleanResolutionNote ??
        "Bildiriminiz moderasyon ekibimiz tarafından incelenerek güncellendi.",
      href: "/profil",
    });

    return {
      ok: true,
      archivedItem,
      report: {
        id: updated.id,
        targetType: resolveTargetType(updated),
        reporterId: updated.reporterId,
        reporterDisplayName: updated.reporter.displayName,
        reportedUserId: updated.reportedUserId,
        reportedUserDisplayName: updated.reportedUser?.displayName ?? null,
        reportedItemId: updated.reportedItemId,
        reportedItemTitle: updated.reportedItem?.title ?? null,
        reportedItemStatus: updated.reportedItem?.status ?? null,
        borrowRequestId: updated.borrowRequestId,
        reportedMessageId: updated.reportedMessageId,
        reportedMessageExcerpt: updated.reportedMessage
          ? updated.reportedMessage.content.slice(0, 180)
          : null,
        reason: updated.reason,
        details: updated.details,
        status: updated.status,
        resolutionNote: updated.resolutionNote,
        resolvedByDisplayName: updated.resolvedBy?.displayName ?? null,
        resolvedAtIso: updated.resolvedAt
          ? updated.resolvedAt.toISOString()
          : null,
        createdAtIso: updated.createdAt.toISOString(),
        updatedAtIso: updated.updatedAt.toISOString(),
      },
      message: archivedItem
        ? "Rapor güncellendi ve ilgili ilan yayından kaldırıldı (Arşivlendi)."
        : "Rapor moderasyon durumu güncellendi.",
    };
  }

  // Local dev fallback store
  const state = getLocalDevState();
  const record = state.reports.get(input.reportId);
  if (!record) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Güncellenmek istenen güvenlik raporu bulunamadı.",
    };
  }

  let archivedItem = false;
  if (input.archiveReportedItem && record.reportedItemId) {
    const item = state.items.get(record.reportedItemId);
    if (item) {
      item.status = "ARCHIVED";
      item.updatedAt = new Date();
      archivedItem = true;
    }
  }

  const now = new Date();
  record.status = input.status;
  record.resolutionNote = cleanResolutionNote;
  record.resolvedById = sessionUser.id;
  record.resolvedAt = isFinalState ? now : null;
  record.updatedAt = now;

  await createNotification({
    userId: record.reporterId,
    type: "REPORT_UPDATED",
    title: "Güvenlik bildiriminiz güncellendi",
    body:
      cleanResolutionNote ??
      "Bildiriminiz moderasyon ekibimiz tarafından incelenerek güncellendi.",
    href: "/profil",
  });

  return {
    ok: true,
    archivedItem,
    report: buildLocalReportView(record),
    message: archivedItem
      ? "Rapor güncellendi ve ilgili ilan yayından kaldırıldı (Arşivlendi)."
      : "Rapor moderasyon durumu güncellendi.",
  };
}
