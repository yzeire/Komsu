import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  ShieldCheck,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { DeleteAccountCard } from "@/components/profile/delete-account-card";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnProfileDashboardData } from "@/lib/profile/profile-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "KVKK, Açık Rıza ve Veri Hakları Merkezi",
  description:
    "KVKK açık rıza durumunuzu inceleyin, tüm kişisel verilerinizi JSON olarak indirin veya hesabınızı silin.",
};

function formatDateTimeTr(iso: string | null): string {
  if (!iso) {
    return "Kayıt sırasında onaylandı";
  }
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "long",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default async function ProfileKvkkDataCenterPage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/profil/kvkk");
  }

  const dashboard = await getOwnProfileDashboardData(sessionUser);
  if (!dashboard) {
    redirect("/onboarding");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <Link
            href="/profil"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Profilime Dön</span>
          </Link>
        </div>

        <section className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="flex items-start gap-3.5">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-status-success-bg text-status-success-fg"
            >
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                KVKK &amp; Kişisel Veri Hakları Merkezi
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                6698 sayılı KVKK Madde 11 kapsamındaki aydınlatma, açık rıza,
                veri taşınabilirliği ve unutulma (silme) haklarınızı tek
                ekrandan yönetebilirsiniz.
              </p>
            </div>
          </div>

          <dl className="mt-6 grid gap-3 border-t border-border pt-6 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-muted/40 p-4">
              <dt className="text-xs font-medium text-muted-foreground">
                KVKK Aydınlatma Metni Onayı
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <CheckCircle2
                  className="h-4 w-4 text-status-success-fg"
                  aria-hidden="true"
                />
                <span>
                  {formatDateTimeTr(dashboard.privateMeta.kvkkAcceptedAtIso)}
                </span>
              </dd>
              <p className="mt-1 text-xs text-muted-foreground">
                Politika sürümü: v{dashboard.privateMeta.kvkkPolicyVersion}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/40 p-4">
              <dt className="text-xs font-medium text-muted-foreground">
                Yaklaşık Mahalle Eşleşmesi Açık Rızası
              </dt>
              <dd className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <CheckCircle2
                  className="h-4 w-4 text-status-success-fg"
                  aria-hidden="true"
                />
                <span>
                  {formatDateTimeTr(dashboard.privateMeta.explicitConsentAtIso)}
                </span>
              </dd>
              <p className="mt-1 text-xs text-muted-foreground">
                Aktif bölge: {dashboard.publicProfile.neighborhoodLabel}
              </p>
            </div>
          </dl>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/60 p-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-foreground">
                Kişisel Verilerimi Dışa Aktar (JSON)
              </h2>
              <p className="text-xs text-muted-foreground">
                Profil bilgilerinizi, rıza kayıtlarınızı, paylaştığınız eşyaları
                ve ödünç geçmişinizi tek dosyada indirin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/kvkk"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Aydınlatma Metni</span>
              </Link>

              <a
                href="/api/account/export"
                download
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-primary sm:text-sm"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Verilerimi İndir (.json)</span>
              </a>
            </div>
          </div>
        </section>

        <DeleteAccountCard />
      </main>
    </div>
  );
}
