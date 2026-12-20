import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Compass,
  MapPin,
  Package,
  Sparkles,
  Star,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ITEM_CATEGORY_LABELS,
  ITEM_SHARING_TYPE_BADGES,
} from "@/lib/constants/status-badges";
import type { PersonalizedRecommendationsResult } from "@/lib/recommendations/recommendation-service";

export interface RecommendedItemsStripProps {
  recommendations: PersonalizedRecommendationsResult;
}

export function RecommendedItemsStrip({
  recommendations,
}: RecommendedItemsStripProps) {
  if (recommendations.items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="recommended-items-heading"
      className="mt-14 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-primary uppercase">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {recommendations.personalized
              ? "İlgi Alanlarına & Konumuna Göre AI Önerileri"
              : "Mahallende Öne Çıkan Müsait Eşyalar"}
          </p>
          <h2
            id="recommended-items-heading"
            className="text-xl font-bold tracking-tight text-foreground sm:text-2xl"
          >
            Yakınında İşine Yarayabilecekler
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/ihtiyaclar"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <span>Aradığın Yoksa İhtiyaç İlanı Aç</span>
          </Link>
          <Link
            href="/kesfet"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-surface-muted px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tümünü Keşfet</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {recommendations.items.map((item) => {
          const sharingBadge = ITEM_SHARING_TYPE_BADGES[item.sharingType];
          return (
            <Link
              key={item.id}
              href={`/ilan/${item.id}`}
              className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="relative h-40 w-full overflow-hidden bg-surface-muted">
                {item.primaryImage ? (
                  <Image
                    src={item.primaryImage.publicUrl}
                    alt={item.primaryImage.altText}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
                    <Package
                      className="h-8 w-8 text-primary/60"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-medium">
                      {ITEM_CATEGORY_LABELS[item.category]}
                    </span>
                  </div>
                )}

                <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                  <StatusBadge meta={sharingBadge} />
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-1.5">
                  <p className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                    <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.recommendationReason}</span>
                  </p>

                  <h3 className="line-clamp-1 text-base font-semibold text-foreground group-hover:text-primary">
                    {item.title}
                  </h3>

                  <p className="text-xs text-muted-foreground">
                    {ITEM_CATEGORY_LABELS[item.category]} • En fazla{" "}
                    {item.maxBorrowDays} gün
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.neighborhoodLabel}</span>
                  </span>

                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-foreground">
                    <Star
                      className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                      aria-hidden="true"
                    />
                    {item.ownerTrustScore.toFixed(1)} • {item.ownerDisplayName}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
