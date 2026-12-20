import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Pencil } from "lucide-react";
import { ItemWizardForm } from "@/components/items/item-wizard-form";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnedItemEditDraft } from "@/lib/items/item-service";
import { uuidSchema } from "@/lib/validations";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

interface EditItemPageProps {
  params: Promise<{ id: string }>;
}

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Eşya İlanını Düzenle",
  description:
    "Paylaştığınız eşya ilanının fotoğrafını, koşullarını ve mahalle gizlilik ayarlarını güncelleyin.",
};

export default async function EditItemPage({ params }: EditItemPageProps) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    redirect(`/giris?next=${encodeURIComponent(`/ilan/${id}/duzenle`)}`);
  }

  const outcome = await getOwnedItemEditDraft(sessionUser, id);
  if (!outcome.ok) {
    if (outcome.reason === "FORBIDDEN") {
      redirect(`/ilan/${id}`);
    }
    notFound();
  }

  const { draft } = outcome;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href={`/ilan/${draft.itemId}`}>
              <ArrowLeft aria-hidden="true" />
              <span>İlan Detayına Dön</span>
            </Link>
          </Button>
        </div>

        <header className="space-y-2">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-primary">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>İlan Düzenleme Modu</span>
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Eşya İlanını Güncelle
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Bilgileri güncellediğinizde arama etiketleri ve semantik eşleştirme
            vektörü otomatik olarak yenilenir.
          </p>
        </header>

        <ItemWizardForm
          mode="edit"
          userId={sessionUser.id}
          initialValues={{
            itemId: draft.itemId,
            title: draft.title,
            category: draft.category,
            condition: draft.condition,
            description: draft.description,
            tags: draft.tags,
            sharingType: draft.sharingType,
            maxBorrowDays: draft.maxBorrowDays,
            depositNote: draft.depositNote,
            cityName: draft.cityName,
            districtName: draft.districtName,
            neighborhoodName: draft.neighborhoodName,
            approxLat: draft.approxLat,
            approxLng: draft.approxLng,
            radiusMeters: draft.approxRadiusMeters,
            existingImage: draft.existingImage,
          }}
        />
      </main>
    </div>
  );
}
