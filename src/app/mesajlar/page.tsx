import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  CalendarRange,
  ChevronRight,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { formatTurkishDateShort } from "@/lib/borrow/calendar-utils";
import { BORROW_REQUEST_STATUS_BADGES } from "@/lib/constants/status-badges";
import { listChatThreadsForUser } from "@/lib/messaging/messaging-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Mesajlarım",
  description:
    "Ödünç taleplerinize bağlı 1-1 güvenli komşu sohbet odalarınızı ve teslim planlamalarınızı yönetin.",
};

function formatShortTimeTr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function MessagesInboxPage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/mesajlar");
  }

  const threads = await listChatThreadsForUser(sessionUser.id);
  const totalUnread = threads.reduce((acc, t) => acc + t.unreadCount, 0);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <header className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-primary">
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gerçek Zamanlı Komşu İletişimi</span>
            {totalUnread > 0 ? (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                {totalUnread} okunmamış
              </span>
            ) : null}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Mesajlarım
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Her ödünç talebi için yalnızca eşya sahibi ve talep eden komşunun
            görebildiği özel 1-1 sohbet odası otomatik olarak açılır.
          </p>
        </header>

        <div className="flex items-start gap-2.5 rounded-2xl border border-status-info-border bg-status-info-bg/60 p-4 text-xs text-status-info-fg">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            Güvenliğiniz için ev adresinizin tamamı yerine mahalle içi ortak
            buluşma noktalarını tercih edin. Tüm mesajlar XSS ve hız sınırı
            korumasından geçer.
          </p>
        </div>

        {threads.length === 0 ? (
          <EmptyState
            icon={MessageCircle}
            title="Henüz aktif bir sohbet odanız yok"
            description="Bir eşya için ödünç talebi gönderdiğinizde veya komşularınızdan talep aldığınızda 1-1 sohbet odanız burada otomatik açılır."
            actionHref="/kesfet"
            actionLabel="Mahallendeki Eşyaları Keşfet"
          />
        ) : (
          <ul aria-label="Sohbet odaları listesi" className="space-y-3">
            {threads.map((thread) => {
              const statusMeta =
                BORROW_REQUEST_STATUS_BADGES[thread.requestStatus];
              return (
                <li key={thread.borrowRequestId}>
                  <Link
                    href={`/mesajlar/${thread.borrowRequestId}`}
                    className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Card className="flex items-center justify-between gap-4 p-4 transition-colors duration-150 hover:border-primary/50 hover:bg-surface-muted/40 sm:p-5">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-foreground sm:text-base">
                            <SafeUserText
                              text={thread.counterpartDisplayName}
                              allowNewlines={false}
                              maxLength={60}
                            />
                          </span>
                          {thread.counterpartNeighborhood ? (
                            <span className="text-xs text-muted-foreground">
                              • {thread.counterpartNeighborhood}
                            </span>
                          ) : null}
                          <StatusBadge meta={statusMeta} />
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                          <span className="font-semibold text-primary">
                            <SafeUserText
                              text={thread.itemTitle}
                              allowNewlines={false}
                              maxLength={100}
                            />
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarRange
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            {formatTurkishDateShort(thread.startDateIso)} –{" "}
                            {formatTurkishDateShort(thread.endDateIso)}
                          </span>
                        </div>

                        <p className="truncate text-xs text-muted-foreground sm:text-sm">
                          {thread.lastMessage ? (
                            <SafeUserText
                              text={thread.lastMessage.content}
                              allowNewlines={false}
                              maxLength={140}
                            />
                          ) : (
                            "Henüz mesaj yok — ilk mesajı göndermek için dokunun."
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <time
                          dateTime={thread.updatedAtIso}
                          className="text-[11px] text-muted-foreground"
                        >
                          {formatShortTimeTr(thread.updatedAtIso)}
                        </time>
                        <div className="flex items-center gap-1.5">
                          {thread.unreadCount > 0 ? (
                            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">
                              {thread.unreadCount > 9
                                ? "9+"
                                : thread.unreadCount}
                            </span>
                          ) : null}
                          <ChevronRight
                            className="h-4 w-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </Card>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
