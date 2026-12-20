import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnProfileDashboardData } from "@/lib/profile/profile-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Profilimi ve Mahallemi Düzenle",
  description:
    "Komşu görünen adınızı, tanıtımınızı ve ~500m gizlilik korumalı mahalle bilginizi güncelleyin.",
};

export default async function EditProfilePage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/profil/duzenle");
  }

  const dashboard = await getOwnProfileDashboardData(sessionUser);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-4">
          <Link
            href="/profil"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Profilime Dön</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Profil ve Mahalle Ayarları
            </h1>
            <p className="text-sm text-muted-foreground">
              Güncellediğiniz konum bilgileri otomatik olarak ~500m mahalle
              hücresine bulanıklaştırılır.
            </p>
          </div>

          <OnboardingWizard
            mode="edit"
            initialValues={{
              fullName: dashboard?.privateMeta.fullName ?? sessionUser.fullName,
              displayName:
                dashboard?.publicProfile.displayName ?? sessionUser.displayName,
              bio: dashboard?.publicProfile.bio ?? "",
              cityName: dashboard?.publicProfile.cityName ?? "İstanbul",
              districtName: dashboard?.publicProfile.districtName ?? "Kadıköy",
              neighborhoodName:
                dashboard?.publicProfile.neighborhoodName ?? "Caferağa",
              radiusMeters: dashboard?.publicProfile.approxRadiusMeters ?? 500,
            }}
          />
        </div>
      </main>
    </div>
  );
}
