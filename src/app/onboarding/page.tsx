import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnProfileDashboardData } from "@/lib/profile/profile-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Mahalle Profilini Tamamla",
  description:
    "2 hızlı adımda komşu profilinizi ve ~500m gizlilik korumalı mahallenizi tanımlayın.",
};

export default async function OnboardingPage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/onboarding");
  }

  const dashboard = await getOwnProfileDashboardData(sessionUser);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="mb-6 space-y-2">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />2 Adımda
              Hızlı Başlangıç
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Hoş geldin, {sessionUser.displayName}!
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Yakın çevrendeki komşularla güvenle eşleşebilmek için profil
              kartını ve yaklaşık mahalleni 1 dakikada tamamla.
            </p>
          </div>

          <OnboardingWizard
            mode="onboarding"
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
