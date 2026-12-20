import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { ModerationDashboard } from "@/components/moderation/moderation-dashboard";
import { Card } from "@/components/ui/card";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { listModerationReports } from "@/lib/moderation/report-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Topluluk Moderasyon Paneli",
  description:
    "KOMŞU mahalle dayanışma platformu güvenlik bildirimleri ve içerik moderasyon paneli.",
};

export default async function ModerationPage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/moderasyon");
  }

  const queue = await listModerationReports({
    sessionUser,
    statusFilter: "ALL",
  });

  if (!queue.ok) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Card className="space-y-4 p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-status-danger-bg text-status-danger-fg">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Moderasyon Erişimi Kısıtlı
          </h1>
          <p className="text-sm text-muted-foreground">
            Bu sayfa yalnızca yetkili KOMŞU topluluk moderatörlerine açıktır.
            Bir ilan, kullanıcı veya mesaj hakkında bildirim göndermek için
            ilgili sayfadaki <strong>Bildir</strong> butonunu kullanabilirsiniz.
          </p>
          <div className="pt-2">
            <Link
              href="/kesfet"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
            >
              Keşfet Sayfasına Dön
            </Link>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-status-info-bg px-3 py-1 text-xs font-semibold text-status-info-fg">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>Topluluk Güvenliği &amp; Moderasyon</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Moderasyon Kuyruğu
        </h1>
        <p className="text-sm text-muted-foreground">
          Komşular tarafından bildirilen ilan, kullanıcı ve mesajları inceleyin;
          gerektiğinde ilanları yayından kaldırın ve bildirim durumlarını
          güncelleyin.
        </p>
      </header>

      <ModerationDashboard
        initialReports={queue.reports}
        initialSummary={queue.summary}
      />
    </main>
  );
}
