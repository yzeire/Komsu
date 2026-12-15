import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { NeighborReviewsSection } from "@/components/profile/borrow-history-section";
import { NeighborProfileCard } from "@/components/profile/neighbor-profile-card";
import { SharedItemsSection } from "@/components/profile/shared-items-section";
import { getPublicNeighborProfilePageData } from "@/lib/profile/profile-service";
import { uuidSchema } from "@/lib/validations";

interface PublicNeighborPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: PublicNeighborPageProps): Promise<Metadata> {
  const { id } = await params;
  const validId = uuidSchema.safeParse(id);
  if (!validId.success) {
    return { title: "Komşu Bulunamadı" };
  }

  const data = await getPublicNeighborProfilePageData(validId.data);
  if (!data) {
    return { title: "Komşu Bulunamadı" };
  }

  return {
    title: `${data.publicProfile.displayName} — Komşu Güven Profili`,
    description: `${data.publicProfile.displayName} adlı komşumuzun paylaşılan eşyaları ve güven rozetleri.`,
  };
}

export default async function PublicNeighborProfilePage({
  params,
}: PublicNeighborPageProps) {
  const { id } = await params;
  const validId = uuidSchema.safeParse(id);
  if (!validId.success) {
    notFound();
  }

  const data = await getPublicNeighborProfilePageData(validId.data);
  if (!data) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center gap-2 rounded-xl border border-border bg-surface-muted/70 px-4 py-2.5 text-xs text-muted-foreground">
          <ShieldCheck
            className="h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>
            <strong>KVKK &amp; Konum Gizliliği Koruması Aktif:</strong> Bu
            sayfada komşumuzun e-posta adresi, tam soyadı ve kesin ev konumu
            asla paylaşılmaz.
          </span>
        </div>

        <NeighborProfileCard profile={data.publicProfile} />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <SharedItemsSection items={data.sharedItems} />
          </div>
          <div className="lg:col-span-5">
            <NeighborReviewsSection reviews={data.receivedReviews} />
          </div>
        </div>
      </main>
    </div>
  );
}
