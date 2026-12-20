import Link from "next/link";
import {
  ArrowRight,
  Compass,
  MapPin,
  Megaphone,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { RecommendedItemsStrip } from "@/components/home/recommended-items-strip";
import { SustainabilityImpactCard } from "@/components/home/sustainability-impact-card";
import { SiteHeader } from "@/components/layout/site-header";
import { TrustBadgePill } from "@/components/profile/trust-badge-pill";
import { StatusBadge } from "@/components/ui/status-badge";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  BORROW_REQUEST_STATUS_BADGES,
  ITEM_SHARING_TYPE_BADGES,
  ITEM_STATUS_BADGES,
  NEED_URGENCY_BADGES,
} from "@/lib/constants/status-badges";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import { getPersonalizedNearbyRecommendations } from "@/lib/recommendations/recommendation-service";
import { getSustainabilityImpactSummary } from "@/lib/sustainability/impact-service";
import { computeNeighborTrustBadges } from "@/lib/trust/trust-badges";

const pillars = [
  {
    icon: Sparkles,
    title: "Yapay Zekâ ile Hızlı Paylaşım",
    description:
      "Fotoğrafı yükle; yapay zekâ eşyayı tanısın, başlık ve kategoriyi saniyeler içinde önersin.",
  },
  {
    icon: MapPin,
    title: "Gizlilik Korumalı Mahalle Keşfi",
    description:
      "Tam ev adresin gizli kalır; yalnızca ~500m bulanıklaştırılmış mahalle yarıçapında komşularla eşleşirsin.",
  },
  {
    icon: ShieldCheck,
    title: "Komşuluk Güven Rozetleri & KVKK",
    description:
      "Doğrulanmış Komşu ve Hızlı Yanıt rozetleri, HttpOnly güvenli oturum ve tek tıkla KVKK veri yönetimi.",
  },
] as const;

const sampleTrustBadges = computeNeighborTrustBadges({
  verificationLevel: "NEIGHBORHOOD_VERIFIED",
  trustScore: 4.95,
  completedSharesCount: 12,
  avgResponseMinutes: 14,
});

const sampleStatusBadges = [
  ITEM_STATUS_BADGES.AVAILABLE,
  ITEM_SHARING_TYPE_BADGES.BORROW,
  BORROW_REQUEST_STATUS_BADGES.RETURNED,
  NEED_URGENCY_BADGES.HIGH,
] as const;

export default async function HomePage() {
  const sessionUser = await getCurrentSessionUser();
  const ownerCtx = sessionUser
    ? await getOwnerDefaultNeighborhoodContext(sessionUser)
    : null;

  const [recommendations, sustainabilityImpact] = await Promise.all([
    getPersonalizedNearbyRecommendations({
      userId: sessionUser?.id ?? null,
      center: ownerCtx
        ? { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng }
        : null,
      limit: 6,
    }),
    getSustainabilityImpactSummary({
      userId: sessionUser?.id ?? null,
      neighborhoodName: ownerCtx?.neighborhoodName ?? null,
      districtName: ownerCtx?.districtName ?? null,
    }),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
        <section aria-labelledby="hero-heading" className="max-w-3xl space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-primary sm:text-sm">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Yapay Zekâ Destekli Komşuluk Dayanışması
            </p>
            <span className="rounded-full border border-border bg-surface-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
              Faz 9 • AI Akıllı Eşleştirme, İhtiyaç Panosu ve Etki Sayacı Hazır
            </span>
          </div>

          <h1
            id="hero-heading"
            className="text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Nadiren kullandığın eşyalar dolapta beklemesin, komşunun işini
            görsün.
          </h1>
          <p className="text-lg leading-relaxed text-muted-foreground">
            KOMŞU, evinde veya yurdunda yılda birkaç kez kullandığın eşyaları
            yakın çevrendeki ihtiyaç sahipleriyle güvenle buluşturur; gereksiz
            tüketimi azaltır ve mahalle kültürünü dijitale taşır.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {sessionUser ? (
              <>
                <Link
                  href="/ilan/ekle"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95"
                >
                  <PlusCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Fotoğrafla Eşya Paylaş</span>
                </Link>
                <Link
                  href={
                    sessionUser.onboardingCompleted ? "/profil" : "/onboarding"
                  }
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted"
                >
                  <span>Komşu Profilime Git</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/kayit"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity duration-150 hover:opacity-95"
                >
                  <span>Mahallene Katıl</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/giris"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-5 py-3 text-sm font-semibold text-foreground transition-colors duration-150 hover:bg-surface-muted"
                >
                  <span>Giriş Yap</span>
                </Link>
              </>
            )}

            <Link
              href="/kesfet"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-primary/40 bg-surface px-4 py-3 text-sm font-semibold text-primary transition-colors duration-150 hover:bg-surface-muted"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
              <span>Yakın Çevreni Keşfet</span>
            </Link>

            <Link
              href="/ihtiyaclar"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold text-foreground transition-colors duration-150 hover:border-primary/50 hover:bg-surface-muted"
            >
              <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>İhtiyacım Var Panosu</span>
            </Link>

            <Link
              href="/komsu/11111111-1111-4111-8111-111111111111"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface-muted px-4 py-3 text-sm font-medium text-foreground transition-colors duration-150 hover:border-primary/50"
            >
              <Users className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Örnek Komşu Güven Profilini İncele</span>
            </Link>
          </div>

          <div className="space-y-2 pt-2">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Komşu Güven &amp; Paylaşım Rozetleri
            </p>
            <div
              aria-label="Komşu güven ve paylaşım rozetleri"
              className="flex flex-wrap items-center gap-2"
            >
              {sampleTrustBadges.map((badge) => (
                <TrustBadgePill key={badge.key} badge={badge} />
              ))}
              {sampleStatusBadges.map((badge) => (
                <StatusBadge key={badge.label} meta={badge} />
              ))}
            </div>
          </div>
        </section>

        <RecommendedItemsStrip recommendations={recommendations} />

        <SustainabilityImpactCard
          impact={sustainabilityImpact}
          isAuthenticated={Boolean(sessionUser)}
        />

        <section
          aria-label="Temel özellikler"
          className="mt-14 grid gap-6 sm:grid-cols-3"
        >
          {pillars.map(({ icon: Icon, title, description }) => (
            <article
              key={title}
              className="rounded-2xl border border-border bg-surface p-6 shadow-xs transition-colors duration-200 hover:border-primary/50"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-muted text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
            </article>
          ))}
        </section>
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6">
          <span>
            KOMŞU Platformu — Güvenlik, Performans ve Mahalle Dayanışması Odaklı
          </span>
          <Link
            href="/kvkk"
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            KVKK Aydınlatma Metni &amp; Gizlilik
          </Link>
        </div>
      </footer>
    </div>
  );
}
