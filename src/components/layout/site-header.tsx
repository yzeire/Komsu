import Link from "next/link";
import {
  CalendarCheck2,
  Compass,
  HandHeart,
  Layers,
  LogOut,
  Megaphone,
  MessageCircle,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth-actions";
import { MobileMenuSheet } from "@/components/layout/mobile-menu-sheet";
import { NotificationCenterDrawer } from "@/components/notifications/notification-center-drawer";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SafeUserText } from "@/components/ui/safe-text";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getTotalUnreadMessagesCount } from "@/lib/messaging/messaging-service";
import { isSessionUserModerator } from "@/lib/moderation/report-service";
import { listNotificationsForUser } from "@/lib/notifications/notification-service";

export async function SiteHeader() {
  const sessionUser = await getCurrentSessionUser();
  const profileHref = sessionUser
    ? sessionUser.onboardingCompleted
      ? "/profil"
      : "/onboarding"
    : "/giris";

  const [notificationFeed, unreadMessagesCount, isModerator] = sessionUser
    ? await Promise.all([
        listNotificationsForUser(sessionUser.id, { limit: 20 }),
        getTotalUnreadMessagesCount(sessionUser.id),
        isSessionUserModerator(sessionUser),
      ])
    : [null, 0, false];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 rounded-xl px-1 transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs"
            >
              <HandHeart className="h-5 w-5" />
            </span>
            <div className="flex flex-col">
              <span className="text-base font-bold tracking-tight text-foreground sm:text-lg">
                KOMŞU
              </span>
              <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline">
                Mahalle Dayanışma Ağı
              </span>
            </div>
          </Link>

          {/* Masaüstü Üst Menü Bağlantıları */}
          <nav
            aria-label="Masaüstü birincil gezinme"
            className="hidden items-center gap-1 md:flex"
          >
            <Link
              href="/kesfet"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-primary"
            >
              <Compass className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Keşfet</span>
            </Link>

            <Link
              href="/ihtiyaclar"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-primary"
            >
              <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>İhtiyaçlar</span>
            </Link>

            {sessionUser ? (
              <>
                <Link
                  href="/talepler"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-primary"
                >
                  <CalendarCheck2
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <span>Taleplerim</span>
                </Link>

                <Link
                  href="/mesajlar"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-primary"
                >
                  <MessageCircle
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  <span>Mesajlar</span>
                  {unreadMessagesCount > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                      {unreadMessagesCount > 9 ? "9+" : unreadMessagesCount}
                    </span>
                  ) : null}
                </Link>

                {isModerator ? (
                  <Link
                    href="/moderasyon"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-primary"
                  >
                    <ShieldAlert
                      className="h-4 w-4 text-status-warning-fg"
                      aria-hidden="true"
                    />
                    <span>Moderasyon</span>
                  </Link>
                ) : null}
              </>
            ) : null}

            <Link
              href="/tasarim-sistemi"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-foreground"
            >
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Tasarım Sistemi</span>
            </Link>

            <Link
              href="/kvkk"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-foreground"
            >
              <ShieldCheck
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <span>KVKK &amp; Gizlilik</span>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <ThemeToggle />

          {sessionUser ? (
            <div className="flex items-center gap-2">
              <NotificationCenterDrawer
                userId={sessionUser.id}
                initialNotifications={notificationFeed?.notifications ?? []}
                initialUnreadCount={notificationFeed?.unreadCount ?? 0}
              />

              <Link
                href="/ilan/ekle"
                className="hidden min-h-11 items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-colors duration-150 hover:bg-primary-hover sm:inline-flex"
              >
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                <span>Eşya Paylaş</span>
              </Link>

              <Link
                href={profileHref}
                className="hidden min-h-11 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-primary/50 md:inline-flex"
              >
                <UserCircle2
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <SafeUserText
                  text={sessionUser.displayName}
                  allowNewlines={false}
                  maxLength={32}
                  className="max-w-32 truncate"
                />
              </Link>

              <form action={signOutAction}>
                <button
                  type="submit"
                  aria-label="Oturumu kapat"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:border-status-danger-border hover:bg-status-danger-bg hover:text-status-danger-fg"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Çıkış</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="hidden items-center gap-2 md:flex">
              <Link
                href="/giris"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted"
              >
                Giriş Yap
              </Link>
              <Link
                href="/kayit"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-colors duration-150 hover:bg-primary-hover"
              >
                Mahallene Katıl
              </Link>
            </div>
          )}

          <MobileMenuSheet
            isAuthenticated={Boolean(sessionUser)}
            displayName={sessionUser?.displayName}
            profileHref={profileHref}
          />
        </div>
      </div>
    </header>
  );
}
