import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Sparkles } from "lucide-react";
import { ItemWizardForm } from "@/components/items/item-wizard-form";
import { SiteHeader } from "@/components/layout/site-header";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Yeni Eşya Paylaş",
  description:
    "Fotoğraf yükleyin, yapay zekâ önerisiyle 3 adımda eşyanızı mahallenizdeki komşularla paylaşın.",
};

export default async function CreateItemPage() {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect("/giris?next=/ilan/ekle");
  }

  const defaultLocation = await getOwnerDefaultNeighborhoodContext(sessionUser);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <header className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Gemini Vision Destekli 3 Adımlı Paylaşım</span>
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Mahallenle Yeni Bir Eşya Paylaş
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Fotoğrafı yükleyin; yapay zekâ başlık, kategori ve açıklamayı
            hazırlasın. Siz yalnızca kontrol edip onaylayın.
          </p>
        </header>

        <ItemWizardForm
          mode="create"
          userId={sessionUser.id}
          initialValues={{
            title: "",
            category: "TOOLS",
            condition: "GOOD",
            description: "",
            tags: [],
            sharingType: "BORROW",
            maxBorrowDays: 7,
            depositNote: "",
            cityName: defaultLocation.cityName,
            districtName: defaultLocation.districtName,
            neighborhoodName: defaultLocation.neighborhoodName,
            approxLat: defaultLocation.approxLat,
            approxLng: defaultLocation.approxLng,
            radiusMeters: defaultLocation.approxRadiusMeters,
            existingImage: null,
          }}
        />
      </main>
    </div>
  );
}
