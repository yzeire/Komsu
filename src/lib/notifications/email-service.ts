import "server-only";
import { escapeHtmlEntities } from "@/lib/security/safe-text";

export type CriticalEmailEventType =
  | "BORROW_REQUEST_CREATED"
  | "BORROW_REQUEST_APPROVED"
  | "RETURN_REMINDER";

export interface EmailNotificationPayload {
  to: string;
  recipientDisplayName: string;
  eventType: CriticalEmailEventType;
  itemTitle: string;
  counterpartDisplayName: string;
  startDateLabel?: string;
  endDateLabel?: string;
  actionPath: string;
}

export interface EmailDispatchRecord {
  id: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  eventType: CriticalEmailEventType;
  provider: "resend" | "local-outbox";
  sentAtIso: string;
}

const globalForEmailOutbox = globalThis as unknown as {
  komsuEmailOutbox?: EmailDispatchRecord[];
};

function getOutbox(): EmailDispatchRecord[] {
  if (!globalForEmailOutbox.komsuEmailOutbox) {
    globalForEmailOutbox.komsuEmailOutbox = [];
  }
  return globalForEmailOutbox.komsuEmailOutbox;
}

export function getLocalEmailOutboxForTest(): EmailDispatchRecord[] {
  return [...getOutbox()];
}

export function resetLocalEmailOutboxForTest(): void {
  globalForEmailOutbox.komsuEmailOutbox = [];
}

function getBaseAppUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:3000";
}

function isResendConfigured(): boolean {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  return Boolean(apiKey && !apiKey.includes("your_resend_api_key"));
}

export function buildCriticalEmailTemplate(
  payload: EmailNotificationPayload,
): { subject: string; text: string; html: string } {
  const safeRecipient = escapeHtmlEntities(payload.recipientDisplayName);
  const safeItem = escapeHtmlEntities(payload.itemTitle);
  const safeCounterpart = escapeHtmlEntities(payload.counterpartDisplayName);
  const safeRange =
    payload.startDateLabel && payload.endDateLabel
      ? escapeHtmlEntities(`${payload.startDateLabel} – ${payload.endDateLabel}`)
      : null;

  const normalizedPath = payload.actionPath.startsWith("/")
    ? payload.actionPath
    : `/${payload.actionPath}`;
  const actionUrl = `${getBaseAppUrl()}${normalizedPath}`;
  const safeActionUrl = escapeHtmlEntities(actionUrl);

  let subject = "KOMŞU Bildirimi";
  let headline = "KOMŞU Dayanışma Bildirimi";
  let bodyText = "";
  let ctaLabel = "KOMŞU'da Görüntüle";

  switch (payload.eventType) {
    case "BORROW_REQUEST_CREATED":
      subject = `Yeni Ödünç Talebi: ${payload.itemTitle}`;
      headline = "Komşunuzdan Yeni Ödünç Talebi Geldi";
      bodyText = `${payload.counterpartDisplayName}, "${payload.itemTitle}" eşyanız için ödünç talebi gönderdi.${payload.startDateLabel && payload.endDateLabel ? ` Tarih aralığı: ${payload.startDateLabel} – ${payload.endDateLabel}.` : ""}`;
      ctaLabel = "Talebi İncele ve Yanıtla";
      break;
    case "BORROW_REQUEST_APPROVED":
      subject = `Talebiniz Onaylandı: ${payload.itemTitle}`;
      headline = "Ödünç Talebiniz Onaylandı";
      bodyText = `${payload.counterpartDisplayName}, "${payload.itemTitle}" için gönderdiğiniz ödünç talebini onayladı. Teslim detaylarını sohbetten planlayabilirsiniz.`;
      ctaLabel = "Sohbeti ve Talebi Aç";
      break;
    case "RETURN_REMINDER":
      subject = `İade Hatırlatması: ${payload.itemTitle}`;
      headline = "Ödünç Aldığınız Eşya İçin İade Hatırlatması";
      bodyText = `"${payload.itemTitle}" eşyasının iade zamanı yaklaşıyor${payload.endDateLabel ? ` (Son tarih: ${payload.endDateLabel})` : ""}. ${payload.counterpartDisplayName} ile iade saatini sohbetten netleştirebilirsiniz.`;
      ctaLabel = "İade Planını Görüntüle";
      break;
  }

  const safeHeadline = escapeHtmlEntities(headline);
  const safeBody = escapeHtmlEntities(bodyText);
  const safeCta = escapeHtmlEntities(ctaLabel);

  const html = `<!DOCTYPE html>
<html lang="tr">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#f8f5f0; padding:24px; color:#1f2933;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e5dfd5; border-radius:16px; padding:24px;">
      <p style="font-size:12px; font-weight:700; color:#b45309; margin:0 0 8px;">KOMŞU • Mahalle Dayanışma Ağı</p>
      <h1 style="font-size:20px; margin:0 0 12px; color:#1f2933;">${safeHeadline}</h1>
      <p style="font-size:14px; line-height:1.6; margin:0 0 12px;">Merhaba <strong>${safeRecipient}</strong>,</p>
      <p style="font-size:14px; line-height:1.6; margin:0 0 16px;">${safeBody}</p>
      ${safeRange ? `<p style="font-size:13px; background:#f8f5f0; padding:10px 12px; border-radius:10px; margin:0 0 16px;"><strong>Paylaşım:</strong> ${safeItem} (${safeCounterpart}) • ${safeRange}</p>` : ""}
      <a href="${safeActionUrl}" style="display:inline-block; background:#c2410c; color:#ffffff; text-decoration:none; font-weight:600; font-size:14px; padding:12px 18px; border-radius:12px;">${safeCta}</a>
      <p style="font-size:11px; color:#64748b; margin:20px 0 0;">Bu e-posta KOMŞU platformundaki kritik paylaşım olayları için otomatik olarak gönderilmiştir.</p>
    </div>
  </body>
</html>`;

  const text = `Merhaba ${payload.recipientDisplayName},\n\n${bodyText}\n\nBağlantı: ${actionUrl}\n\n— KOMŞU Mahalle Dayanışma Ağı`;

  return { subject, text, html };
}

/**
 * Kritik olaylar (yeni talep, onay, iade hatırlatması) için e-posta gönderir.
 * RESEND_API_KEY tanımlıysa Resend API'yi kullanır; aksi halde yerel outbox kaydı oluşturur.
 */
export async function sendCriticalEmailNotification(
  payload: EmailNotificationPayload,
): Promise<{ sent: boolean; record: EmailDispatchRecord }> {
  const { subject, text, html } = buildCriticalEmailTemplate(payload);
  const fromAddress =
    process.env.NOTIFICATION_EMAIL_FROM?.trim() || "KOMSU <bildirim@komsu.app>";
  const sentAtIso = new Date().toISOString();

  if (isResendConfigured()) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [payload.to],
          subject,
          text,
          html,
        }),
      });

      if (response.ok) {
        const json = (await response.json().catch(() => ({}))) as {
          id?: string;
        };
        const record: EmailDispatchRecord = {
          id: json.id ?? `resend-${Date.now()}`,
          to: payload.to,
          subject,
          text,
          html,
          eventType: payload.eventType,
          provider: "resend",
          sentAtIso,
        };
        getOutbox().push(record);
        return { sent: true, record };
      }
    } catch {
      // Ağ veya sağlayıcı hatasında uygulama akışını kesme; yerel kayda düş.
    }
  }

  const fallbackRecord: EmailDispatchRecord = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    to: payload.to,
    subject,
    text,
    html,
    eventType: payload.eventType,
    provider: "local-outbox",
    sentAtIso,
  };
  getOutbox().push(fallbackRecord);
  return { sent: true, record: fallbackRecord };
}
