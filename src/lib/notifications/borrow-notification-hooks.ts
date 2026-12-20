import "server-only";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import { formatTurkishDateShort } from "@/lib/borrow/calendar-utils";
import { sendThreadMessage } from "@/lib/messaging/messaging-service";
import { createNotification } from "@/lib/notifications/notification-service";
import { prisma } from "@/lib/prisma";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type { NotificationTypeValue } from "@/lib/validations/enums";

type BorrowLifecycleNotificationEvent = Extract<
  NotificationTypeValue,
  | "BORROW_REQUEST_CREATED"
  | "BORROW_REQUEST_APPROVED"
  | "BORROW_REQUEST_REJECTED"
  | "BORROW_REQUEST_CANCELLED"
  | "HANDOVER_CONFIRMED"
  | "RETURN_CONFIRMED"
>;

interface LifecycleContext {
  borrowRequestId: string;
  itemTitle: string;
  startDateIso: string;
  endDateIso: string;
  borrower: { id: string; email: string; displayName: string };
  lender: { id: string; email: string; displayName: string };
}

async function resolveLifecycleContext(
  borrowRequestId: string,
): Promise<LifecycleContext | null> {
  if (isDatabaseConfigured()) {
    const req = await prisma.borrowRequest.findUnique({
      where: { id: borrowRequestId },
      include: {
        item: { select: { title: true } },
        borrower: { select: { id: true, email: true, displayName: true } },
        lender: { select: { id: true, email: true, displayName: true } },
      },
    });
    if (!req) return null;
    return {
      borrowRequestId: req.id,
      itemTitle: req.item.title,
      startDateIso: req.startDate.toISOString(),
      endDateIso: req.endDate.toISOString(),
      borrower: req.borrower,
      lender: req.lender,
    };
  }

  const state = getLocalDevState();
  const req = state.borrowRequests.get(borrowRequestId);
  if (!req) return null;
  const item = state.items.get(req.itemId);
  const borrower = state.users.get(req.borrowerId);
  const lender = state.users.get(req.lenderId);
  if (!item || !borrower || !lender) return null;

  return {
    borrowRequestId: req.id,
    itemTitle: item.title,
    startDateIso: req.startDate.toISOString(),
    endDateIso: req.endDate.toISOString(),
    borrower: {
      id: borrower.id,
      email: borrower.email,
      displayName: borrower.displayName,
    },
    lender: {
      id: lender.id,
      email: lender.email,
      displayName: lender.displayName,
    },
  };
}

/**
 * Ödünç talep yaşam döngüsü olaylarında uygulama içi bildirim, kritik e-posta
 * (yeni talep, onay) ve sohbet içi sistem mesajı üretir.
 */
export async function emitBorrowLifecycleNotification(params: {
  eventType: BorrowLifecycleNotificationEvent;
  borrowRequestId: string;
  actorUserId: string;
}): Promise<void> {
  try {
    const ctx = await resolveLifecycleContext(params.borrowRequestId);
    if (!ctx) {
      return;
    }

    const startLabel = formatTurkishDateShort(ctx.startDateIso);
    const endLabel = formatTurkishDateShort(ctx.endDateIso);
    const actor =
      params.actorUserId === ctx.lender.id ? ctx.lender : ctx.borrower;
    const recipient =
      params.actorUserId === ctx.lender.id ? ctx.borrower : ctx.lender;

    let title = "";
    let body = "";
    let systemMessage = "";
    let href = `/mesajlar/${ctx.borrowRequestId}`;
    let criticalEmail:
      | "BORROW_REQUEST_CREATED"
      | "BORROW_REQUEST_APPROVED"
      | null = null;

    switch (params.eventType) {
      case "BORROW_REQUEST_CREATED":
        title = "Yeni ödünç talebi geldi";
        body = `${ctx.borrower.displayName}, "${ctx.itemTitle}" için ${startLabel} – ${endLabel} tarihlerinde ödünç talebi gönderdi.`;
        systemMessage = `Ödünç talebi oluşturuldu (${startLabel} – ${endLabel}). Teslim detaylarını buradan konuşabilirsiniz.`;
        href = "/talepler";
        criticalEmail = "BORROW_REQUEST_CREATED";
        break;
      case "BORROW_REQUEST_APPROVED":
        title = "Ödünç talebiniz onaylandı";
        body = `${ctx.lender.displayName}, "${ctx.itemTitle}" talebinizi onayladı. Teslim saatini sohbetten planlayabilirsiniz.`;
        systemMessage = `Talep onaylandı! 6 haneli teslim kodu oluşturuldu.`;
        href = `/mesajlar/${ctx.borrowRequestId}`;
        criticalEmail = "BORROW_REQUEST_APPROVED";
        break;
      case "BORROW_REQUEST_REJECTED":
        title = "Ödünç talebiniz yanıtlandı";
        body = `${ctx.lender.displayName}, "${ctx.itemTitle}" talebinizi şu an için onaylayamadı.`;
        systemMessage = `Talep eşya sahibi tarafından reddedildi.`;
        href = "/talepler";
        break;
      case "BORROW_REQUEST_CANCELLED":
        title = "Ödünç talebi iptal edildi";
        body = `${actor.displayName}, "${ctx.itemTitle}" için paylaşım talebini iptal etti.`;
        systemMessage = `Talep ${actor.displayName} tarafından iptal edildi.`;
        href = "/talepler";
        break;
      case "HANDOVER_CONFIRMED":
        title = "Eşya teslimi doğrulandı";
        body = `${ctx.borrower.displayName}, "${ctx.itemTitle}" eşyasını 6 haneli kodla teslim aldı.`;
        systemMessage = `Teslim alma 6 haneli güvenlik koduyla doğrulandı. İyi kullanımlar!`;
        href = `/mesajlar/${ctx.borrowRequestId}`;
        break;
      case "RETURN_CONFIRMED":
        title = "İade başarıyla tamamlandı";
        body = `"${ctx.itemTitle}" eşyasının iadesi karşılıklı kodla onaylandı. Dayanışmanız için teşekkürler!`;
        systemMessage = `Eşya iadesi 6 haneli kodla tamamlandı. Komşuluk dayanışmanız için teşekkürler!`;
        href = "/talepler";
        break;
    }

    await createNotification({
      userId: recipient.id,
      type: params.eventType,
      title,
      body,
      href,
      borrowRequestId: ctx.borrowRequestId,
      ...(criticalEmail
        ? {
            emailContext: {
              to: recipient.email,
              recipientDisplayName: recipient.displayName,
              eventType: criticalEmail,
              itemTitle: ctx.itemTitle,
              counterpartDisplayName: actor.displayName,
              startDateLabel: startLabel,
              endDateLabel: endLabel,
            },
          }
        : {}),
    });

    await sendThreadMessage({
      sessionUser: { id: actor.id, displayName: actor.displayName },
      borrowRequestId: ctx.borrowRequestId,
      content: systemMessage,
      isSystemMessage: true,
    });
  } catch {
    // Bildirim/sistem mesajı hatası ana ödünç durum geçişini bozmamalıdır.
  }
}
