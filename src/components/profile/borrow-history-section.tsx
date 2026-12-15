import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, History, Star } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  BORROW_REQUEST_STATUS_BADGES,
  ITEM_CATEGORY_LABELS,
} from "@/lib/constants/status-badges";
import type {
  ProfileBorrowHistoryCardData,
  ProfileReviewCardData,
} from "@/lib/profile/profile-service";

function formatShortDateTr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

interface BorrowHistorySectionProps {
  history: ProfileBorrowHistoryCardData[];
}

export function BorrowHistorySection({ history }: BorrowHistorySectionProps) {
  return (
    <section
      aria-labelledby="borrow-history-heading"
      className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
    >
      <div className="mb-5">
        <h2
          id="borrow-history-heading"
          className="text-lg font-bold tracking-tight text-foreground"
        >
          Ödünç Paylaşım Geçmişi ({history.length})
        </h2>
        <p className="text-xs text-muted-foreground">
          Ödünç verdiğiniz ve komşularınızdan ödünç aldığınız eşyaların takibi
        </p>
      </div>

      {history.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface-muted/40 px-4 py-10 text-center">
          <span
            aria-hidden="true"
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-primary shadow-2xs"
          >
            <History className="h-6 w-6" />
          </span>
          <h3 className="text-sm font-semibold text-foreground">
            Henüz ödünç alma veya verme kaydı yok
          </h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
            Tamamlanan her zamanında teslim ve temiz iade, komşu güven puanınızı
            ve rozetlerinizi güçlendirir.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {history.map((entry) => {
            const isLender = entry.role === "LENDER";
            return (
              <li
                key={entry.id}
                className="rounded-xl border border-border bg-surface-muted/30 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          isLender
                            ? "bg-status-success-bg text-status-success-fg"
                            : "bg-status-info-bg text-status-info-fg"
                        }`}
                      >
                        {isLender ? (
                          <ArrowUpRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowDownLeft
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {isLender ? "Ödünç Verildi" : "Ödünç Alındı"}
                        </span>
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {ITEM_CATEGORY_LABELS[entry.itemCategory]}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-foreground sm:text-base">
                      {entry.itemTitle}
                    </h3>

                    <p className="text-xs text-muted-foreground">
                      Komşu:{" "}
                      <Link
                        href={`/komsu/${entry.counterpartId}`}
                        className="font-semibold text-primary underline-offset-2 hover:underline"
                      >
                        {entry.counterpartDisplayName}
                      </Link>{" "}
                      • {formatShortDateTr(entry.startDateIso)} –{" "}
                      {formatShortDateTr(entry.endDateIso)}
                    </p>
                  </div>

                  <StatusBadge
                    meta={BORROW_REQUEST_STATUS_BADGES[entry.status]}
                  />
                </div>

                {entry.reviewComment ? (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-border/70 bg-surface p-2.5 text-xs text-muted-foreground">
                    <Star
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="text-foreground">
                        {entry.reviewRating}/5:
                      </strong>{" "}
                      “{entry.reviewComment}”
                    </span>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

interface NeighborReviewsSectionProps {
  reviews: ProfileReviewCardData[];
}

export function NeighborReviewsSection({
  reviews,
}: NeighborReviewsSectionProps) {
  return (
    <section
      aria-labelledby="neighbor-reviews-heading"
      className="rounded-2xl border border-border bg-surface p-6 shadow-xs"
    >
      <div className="mb-5">
        <h2
          id="neighbor-reviews-heading"
          className="text-lg font-bold tracking-tight text-foreground"
        >
          Komşu Değerlendirmeleri ({reviews.length})
        </h2>
        <p className="text-xs text-muted-foreground">
          Tamamlanan paylaşımlardan sonra komşuların bıraktığı güven yorumları
        </p>
      </div>

      {reviews.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-surface-muted/40 p-6 text-center text-xs text-muted-foreground">
          Henüz değerlendirme yorumu bulunmuyor.
        </p>
      ) : (
        <ul className="space-y-3">
          {reviews.map((rev) => (
            <li
              key={rev.id}
              className="rounded-xl border border-border bg-surface-muted/30 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <Link
                    href={`/komsu/${rev.authorId}`}
                    className="font-semibold text-foreground hover:text-primary"
                  >
                    {rev.authorDisplayName}
                  </Link>
                  <span className="text-muted-foreground">•</span>
                  <span className="text-muted-foreground">{rev.itemTitle}</span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-status-warning-bg px-2.5 py-0.5 text-xs font-bold text-status-warning-fg">
                  <Star className="h-3.5 w-3.5" aria-hidden="true" />
                  {rev.rating} / 5
                </span>
              </div>

              {rev.comment ? (
                <p className="mt-2 text-sm leading-relaxed text-foreground">
                  “{rev.comment}”
                </p>
              ) : null}

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted-foreground">
                {rev.isOnTime ? (
                  <span className="rounded-md bg-status-success-bg px-2 py-0.5 text-status-success-fg">
                    Zamanında Teslim
                  </span>
                ) : null}
                {rev.isItemClean ? (
                  <span className="rounded-md bg-status-info-bg px-2 py-0.5 text-status-info-fg">
                    Temiz &amp; Özenli İade
                  </span>
                ) : null}
                <span>{formatShortDateTr(rev.createdAtIso)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
