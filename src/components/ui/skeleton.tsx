import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * KOMŞU Temel ve Görünüm Bazlı Loading Skeleton Bileşenleri
 * Server Components uyumludur; sabit yüksekliklerle CLS < 0.1 hedefini korur.
 */
export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-xl bg-surface-muted", className)}
      {...props}
    />
  );
}

export function ItemCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-5 shadow-2xs"
    >
      <div className="space-y-3">
        <Skeleton className="h-40 w-full rounded-xl" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-24 rounded-full" />
        </div>
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
        <Skeleton className="h-4 w-28" />
        <Skeleton className="h-4 w-20" />
      </div>
    </div>
  );
}

export function ItemListSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="İçerikler yükleniyor"
      className="grid gap-4 sm:grid-cols-2"
    >
      {Array.from({ length: count }, (_, idx) => (
        <ItemCardSkeleton key={idx} />
      ))}
      <span className="sr-only">Mahalle ilanları yükleniyor...</span>
    </div>
  );
}

export function DetailViewSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Detay görünümü yükleniyor"
      className="space-y-6"
    >
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <Skeleton className="h-20 w-20 shrink-0 rounded-2xl" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-7 w-52" />
            <Skeleton className="h-4 w-72 max-w-full" />
            <div className="flex flex-wrap gap-2 pt-1">
              <Skeleton className="h-6 w-32 rounded-full" />
              <Skeleton className="h-6 w-24 rounded-full" />
            </div>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-border pt-6 sm:grid-cols-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      </div>
      <ItemListSkeleton count={2} />
      <span className="sr-only">Sayfa detayları yükleniyor...</span>
    </div>
  );
}
