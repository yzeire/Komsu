"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Compass,
  Expand,
  LayoutGrid,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Megaphone,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { DiscoveryItemCard } from "@/components/discovery/discovery-item-card";
import { DynamicNeighborhoodDiscoveryMap } from "@/components/discovery/discovery-map-dynamic";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import type {
  DiscoveryItemCard as DiscoveryItemCardData,
  DiscoverySearchResult,
} from "@/lib/discovery/discovery-service";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
  NEIGHBORHOOD_PRESETS,
} from "@/lib/security/location-privacy";
import { cn } from "@/lib/utils";
import {
  DISCOVERY_RADIUS_LABELS,
  DISCOVERY_RADIUS_OPTIONS,
  getNextLargerRadius,
  type DiscoveryRadiusMeters,
  type DiscoverySortOption,
} from "@/lib/validations/discovery";
import {
  ITEM_CATEGORIES,
  type ItemCategoryValue,
  type ItemSharingTypeValue,
} from "@/lib/validations/enums";

export const SEARCH_DEBOUNCE_MS = 300;

const EXAMPLE_NATURAL_QUERIES = [
  "hafta sonu kamp için mat ve çadır",
  "duvar delmek için matkap",
  "misafir için kahve makinesi",
  "balkon bitkisi budama",
] as const;

const SHARING_TYPE_OPTIONS: ReadonlyArray<{
  value: ItemSharingTypeValue | "";
  label: string;
}> = [
  { value: "", label: "Tüm Paylaşımlar" },
  { value: "BORROW", label: "Ödünç" },
  { value: "GIFT", label: "Hediye" },
  { value: "BOTH", label: "Ödünç / Hediye" },
];

const SORT_OPTIONS: ReadonlyArray<{
  value: DiscoverySortOption;
  label: string;
}> = [
  { value: "relevance", label: "En İlgili (Hibrit)" },
  { value: "distance", label: "En Yakın" },
  { value: "newest", label: "En Yeni" },
];

export interface DiscoveryClientShellProps {
  initialResult: DiscoverySearchResult;
  initialNeighborhoodName: string;
  isAuthenticated: boolean;
}

export function DiscoveryClientShell({
  initialResult,
  initialNeighborhoodName,
  isAuthenticated,
}: DiscoveryClientShellProps) {
  const [items, setItems] = useState<DiscoveryItemCardData[]>(
    initialResult.items,
  );
  const [nextCursor, setNextCursor] = useState<string | null>(
    initialResult.nextCursor,
  );
  const [hasMore, setHasMore] = useState<boolean>(initialResult.hasMore);
  const [totalInRadius, setTotalInRadius] = useState<number>(
    initialResult.totalInRadius,
  );
  const [searchCenter, setSearchCenter] = useState(initialResult.searchCenter);

  const [queryInput, setQueryInput] = useState<string>(
    initialResult.appliedFilters.q ?? "",
  );
  const [debouncedQuery, setDebouncedQuery] = useState<string>(
    initialResult.appliedFilters.q ?? "",
  );
  const [selectedCategory, setSelectedCategory] = useState<
    ItemCategoryValue | undefined
  >(initialResult.appliedFilters.category ?? undefined);
  const [selectedSharingType, setSelectedSharingType] = useState<
    ItemSharingTypeValue | undefined
  >(initialResult.appliedFilters.sharingType ?? undefined);
  const [radiusMeters, setRadiusMeters] = useState<DiscoveryRadiusMeters>(
    initialResult.appliedFilters.radiusMeters,
  );
  const [sort, setSort] = useState<DiscoverySortOption>(
    initialResult.appliedFilters.sort,
  );
  const [centerCoords, setCenterCoords] = useState<{
    lat: number;
    lng: number;
  }>({
    lat: initialResult.searchCenter.lat,
    lng: initialResult.searchCenter.lng,
  });
  const [activeNeighborhoodLabel, setActiveNeighborhoodLabel] =
    useState<string>(initialNeighborhoodName);

  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [needModalOpen, setNeedModalOpen] = useState<boolean>(false);

  const isFirstRenderRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  // 300ms arama debounce (.cursor/rules/02-performance.mdc & faz-6.md)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(queryInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const fetchDiscovery = useCallback(
    async (options: { cursor?: string | null; append?: boolean }) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (options.append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }
      setErrorMessage(null);

      try {
        const params = new URLSearchParams();
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (selectedCategory) params.set("category", selectedCategory);
        if (selectedSharingType) params.set("sharingType", selectedSharingType);
        params.set("lat", String(centerCoords.lat));
        params.set("lng", String(centerCoords.lng));
        params.set("radiusMeters", String(radiusMeters));
        params.set("sort", sort);
        params.set("limit", "12");
        if (options.cursor) params.set("cursor", options.cursor);

        const response = await fetch(
          `/api/discovery/items?${params.toString()}`,
          {
            method: "GET",
            signal: controller.signal,
            headers: { Accept: "application/json" },
          },
        );

        const payload = (await response.json()) as
          | { ok: true; data: DiscoverySearchResult }
          | { ok: false; error?: { message?: string } };

        if (!response.ok || !payload.ok) {
          const msg =
            !payload.ok && payload.error?.message
              ? payload.error.message
              : "Yakın çevredeki eşyalar yüklenirken bir sorun oluştu.";
          setErrorMessage(msg);
          return;
        }

        const data = payload.data;
        setItems((prev) =>
          options.append ? [...prev, ...data.items] : data.items,
        );
        setNextCursor(data.nextCursor);
        setHasMore(data.hasMore);
        setTotalInRadius(data.totalInRadius);
        setSearchCenter(data.searchCenter);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        setErrorMessage(
          "Bağlantı kurulamadı. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.",
        );
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [
      debouncedQuery,
      selectedCategory,
      selectedSharingType,
      centerCoords.lat,
      centerCoords.lng,
      radiusMeters,
      sort,
    ],
  );

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    void fetchDiscovery({ append: false });
  }, [fetchDiscovery]);

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMessage(
        "Tarayıcınız konum servisini desteklemiyor. Yukarıdan mahalle seçebilirsiniz.",
      );
      return;
    }
    setIsLocating(true);
    setErrorMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Konum tarayıcıda da hemen ~500m ızgaraya bulanıklaştırılır
        const blurred = blurCoordinates(
          {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          },
          DEFAULT_PRIVACY_RADIUS_METERS,
        );
        setCenterCoords({ lat: blurred.approxLat, lng: blurred.approxLng });
        setActiveNeighborhoodLabel("Yakın Konumum (~500m gizlilik korumalı)");
        setIsLocating(false);
      },
      () => {
        setErrorMessage(
          "Konum izni alınamadı. Mahalle listesinden konum seçerek keşfe devam edebilirsiniz.",
        );
        setIsLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const handlePresetChange = (presetId: string) => {
    const preset = NEIGHBORHOOD_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const blurred = blurCoordinates(
      preset.center,
      DEFAULT_PRIVACY_RADIUS_METERS,
    );
    setCenterCoords({ lat: blurred.approxLat, lng: blurred.approxLng });
    setActiveNeighborhoodLabel(
      `${preset.neighborhoodName}, ${preset.districtName}`,
    );
  };

  const handleResetFilters = () => {
    setQueryInput("");
    setDebouncedQuery("");
    setSelectedCategory(undefined);
    setSelectedSharingType(undefined);
    setRadiusMeters(3000);
    setSort("relevance");
  };

  const nextLargerRadius = getNextLargerRadius(radiusMeters);
  const hasActiveFilters = Boolean(
    debouncedQuery || selectedCategory || selectedSharingType,
  );

  return (
    <div className="space-y-6">
      {/* Arama ve Konum Üst Paneli */}
      <section
        aria-label="Hibrit arama ve konum filtreleri"
        className="space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-6"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <label htmlFor="discovery-search-input" className="sr-only">
              Yakın çevrede eşya veya doğal dil ihtiyacını ara
            </label>
            <Input
              id="discovery-search-input"
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder='Doğal dille ara: "hafta sonu kamp için mat ve çadır" veya "matkap"'
              className="pr-10 pl-10"
              autoComplete="off"
            />
            {queryInput ? (
              <button
                type="button"
                onClick={() => setQueryInput("")}
                aria-label="Arama metnini temizle"
                className="absolute top-1/2 right-2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none">
              <label htmlFor="neighborhood-preset-select" className="sr-only">
                Mahalle merkezi seç
              </label>
              <MapPin
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-primary"
                aria-hidden="true"
              />
              <select
                id="neighborhood-preset-select"
                aria-label="Mahalle merkezi seç"
                defaultValue="ist-kadikoy-caferaga"
                onChange={(e) => handlePresetChange(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-border bg-surface pr-8 pl-9 text-sm font-medium text-foreground transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-ring sm:w-56"
              >
                {NEIGHBORHOOD_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.neighborhoodName} ({preset.districtName})
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={handleUseMyLocation}
              disabled={isLocating}
              className="shrink-0"
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
              )}
              <span>Konumum</span>
            </Button>
          </div>
        </div>

        {/* Doğal Dil Örnek Aramalar */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Örnek aramalar:</span>
          </span>
          {EXAMPLE_NATURAL_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => setQueryInput(example)}
              className="rounded-full border border-border bg-surface-muted/70 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-surface-muted"
            >
              {example}
            </button>
          ))}
        </div>

        {/* Yarıçap Çipleri + Görünüm Geçişi + Sıralama */}
        <div className="flex flex-col gap-3 border-t border-border pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
              <Compass
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              <span>Yarıçap:</span>
            </span>
            <div
              role="group"
              aria-label="Arama yarıçapı seçimi"
              className="flex flex-wrap items-center gap-1.5"
            >
              {DISCOVERY_RADIUS_OPTIONS.map((radius) => {
                const active = radiusMeters === radius;
                return (
                  <button
                    key={radius}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRadiusMeters(radius)}
                    className={cn(
                      "inline-flex min-h-11 items-center justify-center rounded-xl border px-3.5 text-xs font-semibold transition-colors duration-150",
                      active
                        ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                        : "border-border bg-surface text-foreground hover:bg-surface-muted",
                    )}
                  >
                    {DISCOVERY_RADIUS_LABELS[radius]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-muted-foreground"
                aria-hidden="true"
              />
              <label htmlFor="sharing-type-select" className="sr-only">
                Paylaşım türü
              </label>
              <select
                id="sharing-type-select"
                value={selectedSharingType ?? ""}
                onChange={(e) =>
                  setSelectedSharingType(
                    (e.target.value || undefined) as
                      | ItemSharingTypeValue
                      | undefined,
                  )
                }
                className="min-h-11 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {SHARING_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.label} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label htmlFor="discovery-sort-select" className="sr-only">
                Sıralama
              </label>
              <select
                id="discovery-sort-select"
                value={sort}
                onChange={(e) => setSort(e.target.value as DiscoverySortOption)}
                className="min-h-11 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Liste / Harita Görünüm Geçişi */}
            <div
              role="tablist"
              aria-label="Görünüm modu"
              className="inline-flex rounded-xl border border-border bg-surface-muted p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "list"}
                onClick={() => setViewMode("list")}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors",
                  viewMode === "list"
                    ? "bg-surface text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Liste</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "map"}
                onClick={() => setViewMode("map")}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors",
                  viewMode === "map"
                    ? "bg-surface text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Harita</span>
              </button>
            </div>
          </div>
        </div>

        {/* Kategori Filtre Çipleri */}
        <div
          role="group"
          aria-label="Eşya kategorisi filtresi"
          className="flex gap-1.5 overflow-x-auto pb-1"
        >
          <button
            type="button"
            aria-pressed={!selectedCategory}
            onClick={() => setSelectedCategory(undefined)}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-xs font-semibold transition-colors",
              !selectedCategory
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-foreground hover:bg-surface-muted",
            )}
          >
            Tümü
          </button>
          {ITEM_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(active ? undefined : cat)}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center rounded-full border px-3.5 text-xs font-semibold transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-foreground hover:bg-surface-muted",
                )}
              >
                {ITEM_CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Durum Özeti & Hata Mesajı */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p aria-live="polite" className="font-medium">
          <strong className="text-foreground">{activeNeighborhoodLabel}</strong>{" "}
          çevresinde{" "}
          <strong className="text-foreground">
            {DISCOVERY_RADIUS_LABELS[radiusMeters]}
          </strong>{" "}
          yarıçapta{" "}
          <strong className="text-foreground">{totalInRadius} eşya</strong>{" "}
          bulundu
          {debouncedQuery ? (
            <>
              {" "}
              (arama:{" "}
              <span className="font-semibold text-primary">
                &ldquo;{debouncedQuery}&rdquo;
              </span>
              )
            </>
          ) : null}
          .
        </p>

        {hasActiveFilters ? (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filtreleri Temizle</span>
          </button>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-sm font-medium text-status-danger-fg"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* İçerik Alanı: Yükleniyor / Boş Durum / Harita / Liste */}
      {isLoading ? (
        <div
          aria-busy="true"
          aria-label="Eşyalar aranıyor"
          className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-border bg-surface"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="Bu yarıçapta aradığın kriterde eşya bulunamadı"
          description={
            nextLargerRadius
              ? `${DISCOVERY_RADIUS_LABELS[radiusMeters]} yarıçapta eşleşen ilan yok. Arama yarıçapını ${DISCOVERY_RADIUS_LABELS[nextLargerRadius]}'ye genişletebilir veya komşulara İhtiyaç İlanı açabilirsin.`
              : "5 km yarıçapta bu aramaya uygun eşya şu an paylaşılmamış. Komşuların elinde olabilecek bir eşya için İhtiyaç İlanı açabilir veya filtreleri temizleyebilirsin."
          }
          actionSlot={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {nextLargerRadius ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setRadiusMeters(nextLargerRadius)}
                >
                  <Expand className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Yarıçapı {DISCOVERY_RADIUS_LABELS[nextLargerRadius]}&apos;ye
                    Genişlet
                  </span>
                </Button>
              ) : null}

              <Button
                type="button"
                variant={nextLargerRadius ? "outline" : "default"}
                size="sm"
                onClick={() => setNeedModalOpen(true)}
              >
                <Megaphone className="h-4 w-4" aria-hidden="true" />
                <span>İhtiyaç İlanı Aç</span>
              </Button>

              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Filtreleri Sıfırla</span>
                </Button>
              ) : null}
            </div>
          }
        />
      ) : viewMode === "map" ? (
        <DynamicNeighborhoodDiscoveryMap
          items={items}
          searchCenter={searchCenter}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, idx) => (
              <DiscoveryItemCard
                key={item.id}
                item={item}
                priorityImage={idx < 3}
              />
            ))}
          </div>

          {hasMore && nextCursor ? (
            <div className="flex justify-center pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isLoadingMore}
                onClick={() =>
                  void fetchDiscovery({ cursor: nextCursor, append: true })
                }
              >
                {isLoadingMore ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Yükleniyor...</span>
                  </>
                ) : (
                  <span>Daha Fazla Eşya Yükle</span>
                )}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {/* İhtiyaç İlanı Bilgilendirme & Yönlendirme Diyaloğu */}
      <Dialog open={needModalOpen} onOpenChange={setNeedModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mahallene İhtiyaç İlanı Aç</DialogTitle>
            <DialogDescription>
              Aradığın eşya şu an listede yoksa yakın çevrendeki komşulara
              ihtiyacını duyurabilirsin. İhtiyaç İlanı ve AI Akıllı Eşleştirme
              akışı çok yakında aktif olacak.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl border border-border bg-surface-muted/60 p-3.5 text-xs leading-relaxed text-muted-foreground">
            {debouncedQuery ? (
              <p>
                Aradığın ifade:{" "}
                <strong className="text-foreground">
                  &ldquo;{debouncedQuery}&rdquo;
                </strong>{" "}
                ({activeNeighborhoodLabel} •{" "}
                {DISCOVERY_RADIUS_LABELS[radiusMeters]})
              </p>
            ) : (
              <p>
                Seçili bölge:{" "}
                <strong className="text-foreground">
                  {activeNeighborhoodLabel}
                </strong>{" "}
                ({DISCOVERY_RADIUS_LABELS[radiusMeters]} yarıçap)
              </p>
            )}
            <p className="mt-2">
              Bu arada dolabında kullanmadığın bir eşyayı paylaşarak mahalle
              dayanışma ağını büyütebilirsin.
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNeedModalOpen(false)}
            >
              Kapat
            </Button>
            <Button asChild>
              <Link href={isAuthenticated ? "/ilan/ekle" : "/kayit"}>
                {isAuthenticated ? "Eşya Paylaş" : "Mahallene Katıl"}
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
