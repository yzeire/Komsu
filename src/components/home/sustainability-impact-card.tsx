import Link from "next/link";
import {
  ArrowUpRight,
  Car,
  Coins,
  Leaf,
  Recycle,
  Sparkles,
  TreePine,
  Users,
} from "lucide-react";
import type { SustainabilityImpactSummary } from "@/lib/sustainability/impact-service";

export interface SustainabilityImpactCardProps {
  impact: SustainabilityImpactSummary;
  isAuthenticated: boolean;
}

function formatTry(amount: number): string {
  return new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency: "TRY",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNumberTr(value: number): string {
  return new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: 1,
  }).format(value);
}

export function SustainabilityImpactCard({
  impact,
  isAuthenticated,
}: SustainabilityImpactCardProps) {
  const maxCategoryCo2 = Math.max(
    1,
    ...impact.categoryBreakdown.map((c) => c.co2SavedKg),
  );

  return (
    <section
      aria-labelledby="sustainability-impact-heading"
      className="mt-14 overflow-hidden rounded-3xl border border-border bg-surface shadow-xs"
    >
      <div className="border-b border-border bg-surface-muted/60 px-6 py-5 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-status-success-fg uppercase">
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
              Sürdürülebilirlik Etki Sayacı
            </p>
            <h2
              id="sustainability-impact-heading"
              className="text-xl font-bold tracking-tight text-foreground sm:text-2xl"
            >
              {impact.neighborhoodLabel} Dayanışma Etkisi
            </h2>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-success-border bg-status-success-bg px-3 py-1 text-xs font-semibold text-status-success-fg">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {impact.activeNeighborsCount} aktif komşu paylaşımda
          </span>
        </div>
      </div>

      <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12">
        {/* Sol: 3 Ana Metrik + Eşdeğerler */}
        <div className="space-y-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface-muted/40 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Recycle
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <span>Toplam Paylaşım</span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {formatNumberTr(impact.neighborhoodSharesCount)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Tamamlanan komşu paylaşımı
              </p>
            </div>

            <div className="rounded-2xl border border-status-success-border bg-status-success-bg/50 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-status-success-fg">
                <Leaf className="h-4 w-4" aria-hidden="true" />
                <span>Önlenen Karbon</span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-status-success-fg sm:text-3xl">
                {formatNumberTr(impact.neighborhoodCo2SavedKg)}{" "}
                <span className="text-sm font-semibold">kg</span>
              </p>
              <p className="mt-1 text-xs text-status-success-fg/80">
                Tahmini CO₂e tasarrufu
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-surface-muted/40 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Coins className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Önlenen Tüketim</span>
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {formatTry(impact.neighborhoodMoneySavedTry)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Mahalle bütçesinde kalan
              </p>
            </div>
          </div>

          {/* Çevresel Eşdeğer Şeridi */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface-muted/30 px-4 py-3 text-xs text-foreground">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <TreePine
                className="h-4 w-4 text-status-success-fg"
                aria-hidden="true"
              />
              Yaklaşık{" "}
              <strong>{formatNumberTr(impact.equivalentTreesPlanted)}</strong>{" "}
              ağacın yıllık karbon emilimine eşdeğer
            </span>
            <span className="hidden text-border sm:inline" aria-hidden="true">
              •
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Car className="h-4 w-4 text-primary" aria-hidden="true" />
              <strong>
                {formatNumberTr(impact.equivalentCarKmAvoided)} km
              </strong>{" "}
              araç yolculuğu emisyonu önlendi
            </span>
          </div>

          {/* Kişisel Katkı Kartı */}
          {isAuthenticated ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3.5">
              <div className="space-y-0.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Senin Kişisel Dayanışma Katkın
                </p>
                <p className="text-sm text-foreground">
                  <strong>{impact.userSharesCount}</strong> paylaşım ile{" "}
                  <strong>{formatNumberTr(impact.userCo2SavedKg)} kg CO₂e</strong>{" "}
                  ve{" "}
                  <strong>{formatTry(impact.userMoneySavedTry)}</strong>{" "}
                  gereksiz tüketimi önledin.
                </p>
              </div>
              <Link
                href="/ilan/ekle"
                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
              >
                <span>Yeni Eşya Paylaş</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface-muted/40 px-4 py-3.5">
              <p className="text-xs text-muted-foreground sm:text-sm">
                Mahallene katılıp ilk eşyanı paylaştığında kişisel CO₂ ve
                tasarruf sayacın burada otomatik olarak güncellenir.
              </p>
              <Link
                href="/kayit"
                className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-95"
              >
                <span>Mahallene Katıl</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>

        {/* Sağ: Kategori Bazlı CO2 Görselleştirmesi */}
        <div className="flex flex-col justify-between rounded-2xl border border-border bg-surface-muted/30 p-5 lg:col-span-5">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Kategori Bazlı Karbon Tasarrufu
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              En çok çevresel etki oluşturan paylaşım kategorileri
            </p>

            {impact.categoryBreakdown.length > 0 ? (
              <ul className="mt-4 space-y-3" aria-label="Kategori etki dağılımı">
                {impact.categoryBreakdown.map((entry) => {
                  const widthPercent = Math.max(
                    12,
                    Math.round((entry.co2SavedKg / maxCategoryCo2) * 100),
                  );
                  return (
                    <li key={entry.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium text-foreground">
                          {entry.label}
                        </span>
                        <span className="shrink-0 font-semibold text-status-success-fg">
                          {formatNumberTr(entry.co2SavedKg)} kg CO₂e
                        </span>
                      </div>
                      <div
                        className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted"
                        role="progressbar"
                        aria-valuenow={widthPercent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${entry.label} karbon tasarrufu oranı`}
                      >
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${widthPercent}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">
                Henüz tamamlanan paylaşım verisi oluşmadı. İlk paylaşım
                tamamlandığında kategori dağılımı burada görünecek.
              </p>
            )}
          </div>

          <p className="mt-4 border-t border-border pt-3 text-[11px] text-muted-foreground">
            Tahminler kategori bazlı ortalama yaşam döngüsü üretim emisyon
            katsayılarıyla hesaplanır ve yüksek hız için önbelleklenir.
          </p>
        </div>
      </div>
    </section>
  );
}
