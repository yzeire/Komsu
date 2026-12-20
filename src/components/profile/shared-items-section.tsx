import Image from "next/image";
import Link from "next/link";
import { Clock, PackageOpen, PlusCircle } from "lucide-react";
import { ItemOwnerControls } from "@/components/items/item-owner-controls";
import { Button } from "@/components/ui/button";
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
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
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

          {isOwnProfile ? (
            <Button asChild size="sm">
              <Link href="/ilan/ekle">
                <PlusCircle aria-hidden="true" />
                <span>Yeni Eşya Paylaş</span>
              </Link>
            </Button>
          ) : null}
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="Henüz paylaşılan eşya bulunmuyor"
            description={
              isOwnProfile
                ? "Evinde nadiren kullandığın matkap, merdiven veya kamp çadırını fotoğrafla ekleyerek mahallende ilk paylaşımını başlatabilirsin."
                : "Bu komşumuz henüz aktif bir eşya ilanı yayımlamadı."
            }
            actionLabel={
              isOwnProfile ? "Fotoğrafla İlk Eşyanı Ekle" : undefined
            }
            actionHref={isOwnProfile ? "/ilan/ekle" : undefined}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {items.map((item) => (
              <article
                key={item.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface-muted/30 transition-colors duration-150 hover:border-primary/40"
              >
                <div>
                  {item.primaryImageUrl ? (
                    <Link
                      href={`/ilan/${item.id}`}
                      className="relative block aspect-[4/3] w-full overflow-hidden border-b border-border bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Image
                        src={item.primaryImageUrl}
                        alt={
                          item.primaryImageAlt ??
                          `${item.title} paylaşım fotoğrafı`
                        }
                        fill
                        sizes="(max-width: 640px) 100vw, 320px"
                        unoptimized={item.primaryImageUrl.startsWith("data:")}
                        className="object-cover transition-transform duration-200 hover:scale-[1.02]"
                      />
                    </Link>
                  ) : null}

                  <div className="space-y-2.5 p-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge meta={ITEM_STATUS_BADGES[item.status]} />
                      <StatusBadge
                        meta={ITEM_SHARING_TYPE_BADGES[item.sharingType]}
                      />
                      <StatusBadge
                        meta={ITEM_CONDITION_BADGES[item.condition]}
                      />
                    </div>

                    <div>
                      <span className="text-[11px] font-semibold tracking-wider text-primary uppercase">
                        {ITEM_CATEGORY_LABELS[item.category]}
                      </span>
                      <h3 className="mt-0.5 text-base font-semibold text-foreground">
                        <Link
                          href={`/ilan/${item.id}`}
                          className="rounded-md transition-colors duration-150 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          <SafeUserText
                            text={item.title}
                            allowNewlines={false}
                            maxLength={140}
                          />
                        </Link>
                      </h3>
                      <SafeUserText
                        as="p"
                        text={item.description}
                        maxLength={240}
                        className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 px-4 pb-4">
                  <div className="flex items-center justify-between border-t border-border/70 pt-3 text-xs text-muted-foreground">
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

                  {isOwnProfile ? (
                    <div className="border-t border-border/60 pt-2.5">
                      <ItemOwnerControls
                        itemId={item.id}
                        itemTitle={item.title}
                        currentStatus={item.status}
                        compact
                      />
                    </div>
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
