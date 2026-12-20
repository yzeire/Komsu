import Image from "next/image";
import Link from "next/link";
import {
  Clock,
  MapPin,
  PackageOpen,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  ITEM_CATEGORY_LABELS,
  ITEM_SHARING_TYPE_BADGES,
  ITEM_STATUS_BADGES,
} from "@/lib/constants/status-badges";
import type { DiscoveryItemCard as DiscoveryItemCardData } from "@/lib/discovery/discovery-service";

interface DiscoveryItemCardProps {
  item: DiscoveryItemCardData;
  priorityImage?: boolean;
}

export function DiscoveryItemCard({
  item,
  priorityImage = false,
}: DiscoveryItemCardProps) {
  return (
    <Card className="group flex h-full flex-col overflow-hidden p-0 transition-all duration-200 hover:border-primary/60 hover:shadow-md">
      <Link
        href={`/ilan/${item.id}`}
        className="flex h-full flex-col focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted">
          {item.primaryImage ? (
            <Image
              src={item.primaryImage.publicUrl}
              alt={item.primaryImage.altText}
              fill
              priority={priorityImage}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              unoptimized={item.primaryImage.publicUrl.startsWith("data:")}
              className="object-cover transition-transform duration-200 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
              <PackageOpen
                className="h-9 w-9 text-primary/80"
                aria-hidden="true"
              />
              <span className="text-xs font-medium">
                {ITEM_CATEGORY_LABELS[item.category]}
              </span>
            </div>
          )}

          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
            <StatusBadge meta={ITEM_STATUS_BADGES[item.status]} />
          </div>

          <div className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface/95 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-2xs backdrop-blur-xs">
            <MapPin className="h-3 w-3 text-primary" aria-hidden="true" />
            <span>{item.distanceLabel}</span>
          </div>
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-[11px] font-bold tracking-wider text-primary uppercase">
                {ITEM_CATEGORY_LABELS[item.category]}
              </span>
              <StatusBadge meta={ITEM_SHARING_TYPE_BADGES[item.sharingType]} />
            </div>

            <h3 className="line-clamp-2 text-base font-bold tracking-tight text-foreground transition-colors duration-150 group-hover:text-primary">
              <SafeUserText
                text={item.title}
                allowNewlines={false}
                maxLength={140}
              />
            </h3>

            <SafeUserText
              as="p"
              text={item.descriptionSnippet}
              allowNewlines={false}
              maxLength={160}
              className="line-clamp-2 text-xs leading-relaxed text-muted-foreground"
            />

            {item.matchType === "hybrid" || item.matchType === "semantic" ? (
              <div className="inline-flex items-center gap-1 rounded-full border border-status-info-border bg-status-info-bg px-2.5 py-0.5 text-[11px] font-semibold text-status-info-fg">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>
                  {item.matchType === "hybrid"
                    ? "Hibrit AI Eşleşme"
                    : "Anlamsal Eşleşme"}
                </span>
              </div>
            ) : null}
          </div>

          <div className="space-y-2 border-t border-border pt-3 text-xs">
            <div className="flex items-center justify-between gap-2 text-muted-foreground">
              <span className="truncate font-medium text-foreground">
                <SafeUserText
                  text={item.owner.displayName}
                  allowNewlines={false}
                  maxLength={40}
                />
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-foreground">
                <Star
                  className="h-3.5 w-3.5 fill-current text-accent"
                  aria-hidden="true"
                />
                <span>{item.owner.trustScore.toFixed(1)}</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1 truncate">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {item.neighborhoodName
                    ? `${item.neighborhoodName} Mah.`
                    : "Yakın Mahalle"}{" "}
                  • ~{item.mapZone.radiusMeters}m
                </span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>En fazla {item.maxBorrowDays} gün</span>
              </span>
            </div>
          </div>
        </div>
      </Link>
    </Card>
  );
}
