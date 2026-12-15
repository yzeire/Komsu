import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  MessageSquareQuote,
  Star,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { SafeUserText } from "@/components/ui/safe-text";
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
    <Card className="p-6">
      <section aria-labelledby="borrow-history-heading">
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
          <EmptyState
            icon={History}
            title="Henüz ödünç alma veya verme kaydı yok"
            description="Tamamlanan her zamanında teslim ve temiz iade, komşu güven puanınızı ve rozetlerinizi güçlendirir."
          />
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
                        <SafeUserText
                          text={entry.itemTitle}
                          allowNewlines={false}
                          maxLength={140}
                        />
                      </h3>

                      <p className="text-xs text-muted-foreground">
                        Komşu:{" "}
                        <Link
                          href={`/komsu/${entry.counterpartId}`}
                          className="font-semibold text-primary underline-offset-2 hover:underline"
                        >
                          <SafeUserText
                            text={entry.counterpartDisplayName}
                            allowNewlines={false}
                            maxLength={60}
                          />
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
                        “
                        <SafeUserText
                          text={entry.reviewComment}
                          allowNewlines={false}
                          maxLength={300}
                        />
                        ”
                      </span>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Card>
  );
}

interface NeighborReviewsSectionProps {
  reviews: ProfileReviewCardData[];
}

export function NeighborReviewsSection({
  reviews,
}: NeighborReviewsSectionProps) {
  return (
    <Card className="p-6">
      <section aria-labelledby="neighbor-reviews-heading">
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
          <EmptyState
            icon={MessageSquareQuote}
            title="Henüz değerlendirme yorumu bulunmuyor"
            description="İade edilen paylaşımlardan sonra komşuların bıraktığı güven notları burada yer alır."
          />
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
                      <SafeUserText
                        text={rev.authorDisplayName}
                        allowNewlines={false}
                        maxLength={60}
                      />
                    </Link>
                    <span className="text-muted-foreground">•</span>
                    <SafeUserText
                      text={rev.itemTitle}
                      allowNewlines={false}
                      maxLength={140}
                      className="text-muted-foreground"
                    />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-status-warning-bg px-2.5 py-0.5 text-xs font-bold text-status-warning-fg">
                    <Star className="h-3.5 w-3.5" aria-hidden="true" />
                    {rev.rating} / 5
                  </span>
                </div>

                {rev.comment ? (
                  <p className="mt-2 text-sm leading-relaxed text-foreground">
                    “
                    <SafeUserText text={rev.comment} maxLength={500} />”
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
    </Card>
  );
}
