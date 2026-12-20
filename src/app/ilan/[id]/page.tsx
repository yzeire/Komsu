import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  ArrowLeft,
  Clock,
  Compass,
  MapPin,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCircle2,
} from "lucide-react";
import { ItemImageGallery } from "@/components/items/item-image-gallery";
import { ItemOwnerControls } from "@/components/items/item-owner-controls";
import { ItemQuickRequestButton } from "@/components/items/item-quick-request-button";
import { SiteHeader } from "@/components/layout/site-header";
import { ReportButtonModal } from "@/components/moderation/report-modal";
import { TrustBadgePill } from "@/components/profile/trust-badge-pill";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SafeUserText } from "@/components/ui/safe-text";
import { StatusBadge } from "@/components/ui/status-badge";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getItemBookedDateRanges } from "@/lib/borrow/borrow-service";
import { formatTurkishDateShort } from "@/lib/borrow/calendar-utils";
import {
  ITEM_CATEGORY_LABELS,
  ITEM_CONDITION_BADGES,
  ITEM_SHARING_TYPE_BADGES,
  ITEM_STATUS_BADGES,
} from "@/lib/constants/status-badges";
import { getPublicItemDetailById } from "@/lib/items/item-service";
import { buildPageMetadata, NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";
import { uuidSchema } from "@/lib/validations";

interface ItemDetailPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Aynı istek içinde `generateMetadata` ve sayfa gövdesinin oturum + ilan
 * sorgusunu tek seferde paylaşması için React `cache` ile tekilleştirilir.
 */
const loadItemDetailForRequest = cache(async (id: string) => {
  const sessionUser = await getCurrentSessionUser();
  const item = await getPublicItemDetailById(id, sessionUser?.id);
  return { sessionUser, item };
});

export async function generateMetadata({
  params,
}: ItemDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    return { title: "İlan Bulunamadı", robots: NOINDEX_ROBOTS };
  }
  const { item } = await loadItemDetailForRequest(id);
  if (!item) {
    return { title: "İlan Bulunamadı", robots: NOINDEX_ROBOTS };
  }
  const locationLabel = item.neighborhoodName
    ? ` • ${item.neighborhoodName}`
    : "";
  return buildPageMetadata({
    title: `${item.title}${locationLabel}`,
    description: item.description,
    path: `/ilan/${item.id}`,
    type: "article",
    // Sahibine özel duraklatılmış ilanlar asla indekslenmez.
    noIndex: item.status === "PAUSED",
  });
}

export default async function ItemDetailPage({ params }: ItemDetailPageProps) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const { sessionUser, item } = await loadItemDetailForRequest(id);
  if (!item) {
    notFound();
  }
  const bookedRanges = await getItemBookedDateRanges(item.id);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/kesfet">
                <Compass aria-hidden="true" />
                <span>Keşfe Dön</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href={item.isOwner ? "/profil" : `/komsu/${item.owner.id}`}>
                <ArrowLeft aria-hidden="true" />
                <span>
                  {item.isOwner ? "Profilime Dön" : "Komşu Profiline Dön"}
                </span>
              </Link>
            </Button>
          </div>

          {item.isOwner ? (
            <ItemOwnerControls
              itemId={item.id}
              itemTitle={item.title}
              currentStatus={item.status}
              redirectOnDelete
            />
          ) : sessionUser ? (
            <ReportButtonModal
              targetLabel="Bu İlan"
              reportedItemId={item.id}
              reportedUserId={item.owner.id}
              defaultReason="INAPPROPRIATE_CONTENT"
              buttonLabel="İlanı Bildir"
              compact
            />
          ) : null}
        </div>

        {item.status === "PAUSED" && item.isOwner ? (
          <div
            role="status"
            className="rounded-2xl border border-status-warning-border bg-status-warning-bg p-4 text-xs font-medium text-status-warning-fg"
          >
            Bu eşya ilanı şu anda{" "}
            <strong>Geçici Olarak Paylaşıma Kapalı</strong> durumdadır ve diğer
            komşulara gösterilmemektedir. İstediğiniz an üstteki{" "}
            <strong>Paylaşıma Aç</strong> düğmesiyle yeniden yayına
            alabilirsiniz.
          </div>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <ItemImageGallery images={item.images} category={item.category} />

            <Card className="space-y-4 p-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge meta={ITEM_STATUS_BADGES[item.status]} />
                <StatusBadge
                  meta={ITEM_SHARING_TYPE_BADGES[item.sharingType]}
                />
                <StatusBadge meta={ITEM_CONDITION_BADGES[item.condition]} />
                {item.aiConfidence !== null ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-primary">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>AI Destekli İlan</span>
                  </span>
                ) : null}
              </div>

              <div>
                <p className="text-xs font-bold tracking-wider text-primary uppercase">
                  {ITEM_CATEGORY_LABELS[item.category]}
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  <SafeUserText
                    text={item.title}
                    allowNewlines={false}
                    maxLength={140}
                  />
                </h1>
              </div>

              <SafeUserText
                as="p"
                text={item.description}
                maxLength={3000}
                className="text-sm leading-relaxed text-foreground"
              />

              {item.aiGeneratedTags.length > 0 ? (
                <div
                  aria-label="Eşya etiketleri"
                  className="flex flex-wrap gap-1.5 border-t border-border pt-4"
                >
                  {item.aiGeneratedTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-foreground"
                    >
                      <Tag
                        className="h-3 w-3 text-primary"
                        aria-hidden="true"
                      />
                      <SafeUserText
                        text={tag}
                        allowNewlines={false}
                        maxLength={32}
                      />
                    </span>
                  ))}
                </div>
              ) : null}
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <Card className="space-y-4 p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                  Müsaitlik &amp; Teslim Bilgileri
                </h2>
                <StatusBadge meta={ITEM_STATUS_BADGES[item.status]} />
              </div>

              <ItemQuickRequestButton
                itemId={item.id}
                itemTitle={item.title}
                ownerDisplayName={item.owner.displayName}
                status={item.status}
                sharingType={item.sharingType}
                maxBorrowDays={item.maxBorrowDays}
                isAuthenticated={Boolean(sessionUser)}
                isOwner={item.isOwner}
                bookedRanges={bookedRanges}
              />

              {bookedRanges.length > 0 ? (
                <div className="rounded-xl border border-status-warning-border bg-status-warning-bg/60 p-3 text-xs text-status-warning-fg">
                  <p className="font-semibold">
                    Takvimde Rezerve / Dolu Tarihler ({bookedRanges.length})
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {bookedRanges.slice(0, 3).map((range) => (
                      <li key={`${range.startDateIso}-${range.endDateIso}`}>
                        • {formatTurkishDateShort(range.startDateIso)} –{" "}
                        {formatTurkishDateShort(range.endDateIso)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <dl className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      Maksimum Ödünç Süresi
                    </dt>
                    <dd className="font-semibold text-foreground">
                      En fazla {item.maxBorrowDays} gün
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      Yaklaşık Mahalle Konumu
                    </dt>
                    <dd className="font-medium text-foreground">
                      <SafeUserText
                        text={item.neighborhoodLabel}
                        allowNewlines={false}
                        maxLength={160}
                      />
                    </dd>
                  </div>
                </div>
              </dl>

              {item.depositNote ? (
                <div className="rounded-xl border border-border bg-surface-muted/60 p-3.5 text-xs leading-relaxed">
                  <p className="font-semibold text-foreground">
                    Komşunun Teslim &amp; Özen Notu
                  </p>
                  <SafeUserText
                    as="p"
                    text={item.depositNote}
                    maxLength={280}
                    className="mt-1 text-muted-foreground"
                  />
                </div>
              ) : null}

              <div className="rounded-xl border border-status-success-border bg-status-success-bg/70 p-3.5 text-xs text-status-success-fg">
                <div className="flex items-start gap-2">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Tam ev adresi gizlidir. Teslim buluşma noktası komşular
                    arasında talep onaylandıktan sonra kararlaştırılır.
                  </span>
                </div>
              </div>
            </Card>

            <Card className="space-y-4 p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-foreground">
                  Paylaşan Komşu
                </h2>
                <span className="text-xs font-semibold text-primary">
                  Güven Puanı: {item.owner.trustScore.toFixed(1)} / 5.0
                </span>
              </div>

              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-surface-muted text-primary"
                >
                  <UserCircle2 className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    <SafeUserText
                      text={item.owner.displayName}
                      allowNewlines={false}
                      maxLength={60}
                    />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {item.owner.completedSharesCount} tamamlanmış komşu
                    paylaşımı
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {item.owner.trustBadges.map((badge) => (
                  <TrustBadgePill key={badge.key} badge={badge} />
                ))}
              </div>

              <Button asChild variant="outline" className="w-full">
                <Link href={`/komsu/${item.owner.id}`}>
                  Komşu Güven Profilini Gör
                </Link>
              </Button>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
