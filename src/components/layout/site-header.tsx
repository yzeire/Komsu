import Link from "next/link";
import { HandHeart, LogOut, ShieldCheck, UserCircle2 } from "lucide-react";
import { signOutAction } from "@/app/actions/auth-actions";
import { getCurrentSessionUser } from "@/lib/auth/session";

export async function SiteHeader() {
  const sessionUser = await getCurrentSessionUser();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2.5 rounded-xl px-1 transition-opacity duration-150 hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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

        <nav
          aria-label="Ana gezinme"
          className="flex items-center gap-2 sm:gap-3"
        >
          <Link
            href="/kvkk"
            className="hidden min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:inline-flex"
          >
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            KVKK &amp; Gizlilik
          </Link>

          {sessionUser ? (
            <div className="flex items-center gap-2">
              <Link
                href={
                  sessionUser.onboardingCompleted ? "/profil" : "/onboarding"
                }
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <UserCircle2
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <span className="max-w-32 truncate">
                  {sessionUser.displayName}
                </span>
              </Link>

              <form action={signOutAction}>
                <button
                  type="submit"
                  aria-label="Oturumu kapat"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:border-status-danger-border hover:bg-status-danger-bg hover:text-status-danger-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Çıkış</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/giris"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Giriş Yap
              </Link>
              <Link
                href="/kayit"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Mahallene Katıl
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
