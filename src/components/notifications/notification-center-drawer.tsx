"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarCheck2,
  CheckCheck,
  CheckCircle2,
  Clock,
  HandHeart,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/messaging-actions";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SafeUserText } from "@/components/ui/safe-text";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { NotificationItemView } from "@/lib/notifications/notification-service";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { NotificationTypeValue } from "@/lib/validations/enums";

export interface NotificationCenterDrawerProps {
  userId: string;
  initialNotifications: NotificationItemView[];
  initialUnreadCount: number;
}

function formatNotificationTimeTr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "Az önce";
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function NotificationTypeIcon({ type }: { type: NotificationTypeValue }) {
  switch (type) {
    case "BORROW_REQUEST_CREATED":
      return (
        <CalendarCheck2
          className="h-4 w-4 text-primary"
          aria-hidden="true"
        />
      );
    case "BORROW_REQUEST_APPROVED":
      return (
        <CheckCircle2
          className="h-4 w-4 text-status-success-fg"
          aria-hidden="true"
        />
      );
    case "BORROW_REQUEST_REJECTED":
    case "BORROW_REQUEST_CANCELLED":
      return (
        <XCircle
          className="h-4 w-4 text-status-danger-fg"
          aria-hidden="true"
        />
      );
    case "HANDOVER_CONFIRMED":
    case "RETURN_CONFIRMED":
      return (
        <ShieldCheck
          className="h-4 w-4 text-status-success-fg"
          aria-hidden="true"
        />
      );
    case "RETURN_REMINDER":
      return (
        <Clock
          className="h-4 w-4 text-status-warning-fg"
          aria-hidden="true"
        />
      );
    case "NEED_MATCH_SUGGESTION":
      return (
        <Sparkles
          className="h-4 w-4 text-primary"
          aria-hidden="true"
        />
      );
    case "NEED_OFFER_RECEIVED":
      return (
        <HandHeart
          className="h-4 w-4 text-status-success-fg"
          aria-hidden="true"
        />
      );
    case "NEW_MESSAGE":
    default:
      return (
        <MessageCircle
          className="h-4 w-4 text-status-info-fg"
          aria-hidden="true"
        />
      );
  }
}

export function NotificationCenterDrawer({
  userId,
  initialNotifications,
  initialUnreadCount,
}: NotificationCenterDrawerProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] =
    useState<NotificationItemView[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState<number>(initialUnreadCount);
  const [isPending, startTransition] = useTransition();

  const refreshNotifications = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications?limit=25", {
        cache: "no-store",
      });
      if (!response.ok) return;
      const json = (await response.json()) as {
        ok?: boolean;
        notifications?: NotificationItemView[];
        unreadCount?: number;
      };
      if (json.ok && Array.isArray(json.notifications)) {
        setNotifications(json.notifications);
        if (typeof json.unreadCount === "number") {
          setUnreadCount(json.unreadCount);
        }
      }
    } catch {
      // Ağ hatasında mevcut listeyi koru
    }
  }, []);

  // Supabase Realtime aboneliği + bileşen kapanışında temizlik (cleanup)
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      return;
    }

    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void refreshNotifications();
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void refreshNotifications();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [userId, refreshNotifications]);

  // Çekmece açıldığında en güncel bildirimleri çek
  useEffect(() => {
    if (open) {
      void refreshNotifications();
    }
  }, [open, refreshNotifications]);

  const handleOpenNotification = (item: NotificationItemView) => {
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));

      startTransition(async () => {
        const res = await markNotificationReadAction({
          notificationId: item.id,
        });
        if (typeof res.unreadCount === "number") {
          setUnreadCount(res.unreadCount);
        }
      });
    }

    setOpen(false);
    if (item.href && item.href.startsWith("/")) {
      router.push(item.href);
    }
  };

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);

    startTransition(async () => {
      await markAllNotificationsReadAction();
    });
  };

  const badgeLabel = unreadCount > 9 ? "9+" : String(unreadCount);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={
            unreadCount > 0
              ? `Bildirim merkezi (${unreadCount} okunmamış bildirim)`
              : "Bildirim merkezi"
          }
          className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground shadow-xs"
            >
              {badgeLabel}
            </span>
          ) : null}
        </button>
      </SheetTrigger>

      <SheetContent
        side="right"
        className="flex w-full max-w-md flex-col gap-0 p-0 sm:max-w-md"
      >
        <div className="border-b border-border px-5 pt-5 pb-4">
          <SheetHeader>
            <div className="flex items-center justify-between gap-2 pr-8">
              <SheetTitle className="flex items-center gap-2">
                <span>Bildirimler</span>
                {unreadCount > 0 ? (
                  <span className="inline-flex items-center rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold text-primary">
                    {unreadCount} yeni
                  </span>
                ) : null}
              </SheetTitle>
            </div>
            <SheetDescription>
              Ödünç talepleri, onaylar, mesajlar ve iade hatırlatmaları
            </SheetDescription>
          </SheetHeader>

          {unreadCount > 0 ? (
            <div className="mt-3 flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isPending}
                onClick={handleMarkAllRead}
                className="h-8 px-2.5 text-xs text-primary hover:bg-surface-muted"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tümünü okundu işaretle</span>
              </Button>
            </div>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Henüz bildiriminiz yok"
              description="Yeni ödünç talepleri, onaylar, mesajlar ve yaklaşan iade hatırlatmaları burada anlık olarak görünecek."
              className="my-6"
            />
          ) : (
            <ul
              aria-label="Bildirim listesi"
              className="space-y-2"
            >
              {notifications.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleOpenNotification(item)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                      item.isRead
                        ? "border-border bg-surface hover:bg-surface-muted/70"
                        : "border-primary/30 bg-primary/5 hover:bg-primary/10",
                    )}
                  >
                    <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface">
                      <NotificationTypeIcon type={item.type} />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <SafeUserText
                          as="span"
                          text={item.title}
                          allowNewlines={false}
                          maxLength={120}
                          className={cn(
                            "text-sm leading-snug",
                            item.isRead
                              ? "font-medium text-foreground"
                              : "font-bold text-foreground",
                          )}
                        />
                        {!item.isRead ? (
                          <span
                            aria-label="Okunmamış"
                            className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                          />
                        ) : null}
                      </div>

                      <SafeUserText
                        as="p"
                        text={item.body}
                        allowNewlines={false}
                        maxLength={220}
                        className="line-clamp-2 text-xs leading-relaxed text-muted-foreground"
                      />

                      <div className="flex items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                        <time dateTime={item.createdAtIso}>
                          {formatNotificationTimeTr(item.createdAtIso)}
                        </time>
                        {item.emailSentAtIso ? (
                          <span className="rounded-md bg-surface-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                            E-posta gönderildi
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
