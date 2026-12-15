import { Clock, PackageOpen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ITEM_CATEGORY_LABELS,
  ITEM_CONDITION_BADGES,
  ITEM_SHARING_TYPE_BADGES,
  ITEM_STATUS_BADGES,
} from "@/lib/constants/status-badges";
import type { ProfileSharedItemCardData } from "@/lib/profile/profile-service";

interface SharedItemsSectionProps {
  items: ProfileSharedItemCardData[];
  isOwnProfile?: boolean;
}

export function SharedItemsSection({
  items,
  isOwnProfile = false,
}: SharedItemsSectionProps) {
  return (
    <Card as-section="true" className="p-6">
      <section aria-labelledby="shared-items-heading">
        <div className="mb-5 flex items-center justify-between gap-2">
          <div>
            <h2
              id="shared-items-heading"
              className="text-lg font-bold tracking-tight text-foreground"
            >
              Paylaşılan Eşyalar ({items.length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Mahalle dayanışmasına açılan kullanılabilir eşyalar
            </p>
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="Henüz paylaşılan eşya bulunmuyor"
            description={
              isOwnProfile
                ? "Evinde nadiren kullandığın matkap, merdiven veya kamp çadırını ekleyerek mahallende ilk paylaşımını başlatabilirsin."
                : "Bu komşumuz henüz aktif bir eşya ilanı yayımlamadı."
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-surface-muted/30 p-4 transition-colors duration-150 hover:border-primary/40"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge meta={ITEM_STATUS_BADGES[item.status]} />
                    <StatusBadge
                      meta={ITEM_SHARING_TYPE_BADGES[item.sharingType]}
                    />
                    <StatusBadge meta={ITEM_CONDITION_BADGES[item.condition]} />
                  </div>

                  <div>
                    <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">
                      {ITEM_CATEGORY_LABELS[item.category]}
                    </span>
                    <h3 className="mt-0.5 text-base font-semibold text-foreground">
                      <SafeUserText
                        text={item.title}
                        allowNewlines={false}
                        maxLength={140}
                      />
                    </h3>
                    <SafeUserText
                      as="p"
                      text={item.description}
                      maxLength={240}
                      className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground"
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>En fazla {item.maxBorrowDays} gün ödünç</span>
                  </span>
                  {item.neighborhoodName ? (
                    <SafeUserText
                      text={`${item.neighborhoodName} Mah.`}
                      allowNewlines={false}
                      maxLength={80}
                    />
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </Card>
  );
}
