import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarCheck2, ShieldCheck } from "lucide-react";
import { BorrowRequestsDashboard } from "@/components/borrow/borrow-requests-dashboard";
import { SiteHeader } from "@/components/layout/site-header";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { listBorrowRequestsForUser } from "@/lib/borrow/borrow-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Paylaşım Taleplerim",
  description:
    "Gelen ve gönderdiğiniz ödünç alma taleplerini, takvim durumunu ve 6 haneli teslim/iade doğrulama kodlarını güvenle yönetin.",
};

export default async function BorrowRequestsPage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/talepler");
  }

  const { incoming, outgoing } = await listBorrowRequestsForUser(sessionUser.id);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <header className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-primary">
            <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ödünç &amp; Teslim Yönetimi</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Paylaşım Taleplerim
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Komşularınızla olan ödünç süreçlerinizi adım adım takip edin, tarih
            çakışması olmadan onaylayın ve tek kullanımlık 6 haneli kodlarla
            teslim/iadeyi karşılıklı doğrulayın.
          </p>
        </header>

        <div className="flex items-start gap-2.5 rounded-2xl border border-status-info-border bg-status-info-bg/70 p-4 text-xs text-status-info-fg">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            <strong>Karşılıklı Güvenlik Kodu Nasıl Çalışır?</strong> Talep
            onaylandığında eşya sahibi 6 haneli <strong>Teslim Kodu</strong>{" "}
            alır; ödünç alan komşu bu kodu girerek teslimi onaylar. Ardından
            ödünç alan komşuya 6 haneli <strong>İade Kodu</strong> verilir ve
            iade anında eşya sahibi bu kodu girerek paylaşımı tamamlar.
          </p>
        </div>

        <BorrowRequestsDashboard incoming={incoming} outgoing={outgoing} />
      </main>
    </div>
  );
}
