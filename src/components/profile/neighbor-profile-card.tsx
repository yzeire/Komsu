import Link from "next/link";
import {
  CalendarDays,
  Clock,
  ExternalLink,
  FileCheck2,
  Handshake,
  MapPin,
  PencilLine,
  Star,
} from "lucide-react";
import { TrustBadgePill } from "@/components/profile/trust-badge-pill";
import { SafeUserText } from "@/components/ui/safe-text";
import type { PublicNeighborProfile } from "@/lib/trust/trust-badges";

interface NeighborProfileCardProps {
  profile: PublicNeighborProfile;
  isOwnProfile?: boolean;
  privateEmail?: string;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "K";
  const second = parts[1]?.[0] ?? "";
  return `${first}${second}`.toUpperCase();
}

function formatMonthYearTr(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      month: "long",
      year: "numeric",
    }).format(new Date(isoDate));
  } catch {
    return "2026";
  }
}

export function NeighborProfileCard({
  profile,
  isOwnProfile = false,
  privateEmail,
}: NeighborProfileCardProps) {
  return (
    <section
      aria-labelledby="neighbor-profile-heading"
      className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
        <div className="flex items-start gap-4 sm:gap-5">
          <div
            aria-hidden="true"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary text-xl font-bold tracking-tight text-primary-foreground shadow-xs sm:h-20 sm:w-20 sm:text-2xl"
          >
            {getInitials(profile.displayName)}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1
                id="neighbor-profile-heading"
                className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
              >
                <SafeUserText
                  text={profile.displayName}
                  allowNewlines={false}
                  maxLength={60}
                />
              </h1>
              {isOwnProfile && privateEmail ? (
                <span className="rounded-lg border border-border bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {privateEmail} (Yalnızca size görünür)
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-muted-foreground sm:text-sm">
              <span className="inline-flex items-center gap-1.5 text-foreground">
                <MapPin
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>{profile.neighborhoodLabel}</span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {formatMonthYearTr(profile.joinedAtIso)}&apos;den beri komşu
                </span>
              </span>
            </div>

            <div
              aria-label="Komşu güven rozetleri"
              className="flex flex-wrap items-center gap-2 pt-1"
            >
              {profile.trustBadges.map((badge) => (
                <TrustBadgePill key={badge.key} badge={badge} />
              ))}
            </div>
          </div>
        </div>

        {isOwnProfile ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/profil/duzenle"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-xs font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary sm:text-sm"
            >
              <PencilLine className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Profili Düzenle</span>
            </Link>
            <Link
              href="/profil/kvkk"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3.5 py-2 text-xs font-semibold text-foreground transition-colors duration-150 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary sm:text-sm"
            >
              <FileCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>KVKK &amp; Verilerim</span>
            </Link>
            <Link
              href={`/komsu/${profile.id}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Herkese Açık Görünüm</span>
            </Link>
          </div>
        ) : null}
      </div>

      {profile.bio ? (
        <SafeUserText
          as="p"
          text={profile.bio}
          maxLength={500}
          className="mt-5 max-w-3xl rounded-xl border border-border/70 bg-surface-muted/50 p-4 text-sm leading-relaxed text-foreground"
        />
      ) : null}

      {/* Güven Metrikleri Özeti */}
      <dl className="mt-6 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-warning-bg text-status-warning-fg"
          >
            <Star className="h-5 w-5" />
          </span>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              Komşu Güven Puanı
            </dt>
            <dd className="text-lg font-bold tracking-tight text-foreground">
              {profile.trustScore.toFixed(2)}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                / 5.00 ({profile.reviewsCount} yorum)
              </span>
            </dd>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-success-bg text-status-success-fg"
          >
            <Handshake className="h-5 w-5" />
          </span>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              Tamamlanan Paylaşım
            </dt>
            <dd className="text-lg font-bold tracking-tight text-foreground">
              {profile.completedSharesCount}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                kez dayanışma
              </span>
            </dd>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted/40 p-3.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-status-info-bg text-status-info-fg"
          >
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <dt className="text-xs font-medium text-muted-foreground">
              Ortalama Yanıt Süresi
            </dt>
            <dd className="text-lg font-bold tracking-tight text-foreground">
              {profile.avgResponseMinutes !== null ? (
                <>
                  ~{profile.avgResponseMinutes}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    dakika
                  </span>
                </>
              ) : (
                <span className="text-sm font-medium text-muted-foreground">
                  Yeni hesaplanıyor
                </span>
              )}
            </dd>
          </div>
        </div>
      </dl>
    </section>
  );
}
