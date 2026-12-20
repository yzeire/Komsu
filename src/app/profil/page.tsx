import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import {
  BorrowHistorySection,
  NeighborReviewsSection,
} from "@/components/profile/borrow-history-section";
import { NeighborProfileCard } from "@/components/profile/neighbor-profile-card";
import { SharedItemsSection } from "@/components/profile/shared-items-section";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnProfileDashboardData } from "@/lib/profile/profile-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Komşu Profilim",
  description:
    "Paylaştığınız eşyaları, ödünç geçmişinizi ve komşuluk güven rozetlerinizi yönetin.",
};

export default async function OwnProfilePage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/profil");
  }

  const dashboard = await getOwnProfileDashboardData(sessionUser);
  if (!dashboard) {
    redirect("/onboarding");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <NeighborProfileCard
          profile={dashboard.publicProfile}
          isOwnProfile
          privateEmail={dashboard.privateMeta.email}
        />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <SharedItemsSection items={dashboard.sharedItems} isOwnProfile />
            <BorrowHistorySection history={dashboard.borrowHistory} />
          </div>

          <div className="space-y-6 lg:col-span-5">
            <NeighborReviewsSection reviews={dashboard.receivedReviews} />
          </div>
        </div>
      </main>
    </div>
  );
}
