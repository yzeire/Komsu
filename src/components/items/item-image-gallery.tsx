"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, PackageOpen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import type { PublicItemImageView } from "@/lib/items/item-service";
import { cn } from "@/lib/utils";
import type { ItemCategoryValue } from "@/lib/validations/enums";

export interface ItemImageGalleryProps {
  images: readonly PublicItemImageView[];
  category: ItemCategoryValue;
}

/**
 * Optimize Edilmiş Eşya Görsel Galerisi:
 * - `next/image` ile WebP/AVIF responsive görsel sunumu ve sabit `aspect-[4/3]` CLS koruması
 * - Çoklu görsellerde klavye erişilebilir ileri/geri ve küçük önizleme (thumbnail) seçimi
 */
export function ItemImageGallery({ images, category }: ItemImageGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  if (images.length === 0) {
    return (
      <Card className="overflow-hidden p-0">
        <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 bg-surface-muted text-muted-foreground">
          <PackageOpen className="h-10 w-10 text-primary" aria-hidden="true" />
          <span className="text-xs font-medium">
            {ITEM_CATEGORY_LABELS[category]}
          </span>
        </div>
      </Card>
    );
  }

  const safeIndex = Math.min(activeIndex, images.length - 1);
  const current = images[safeIndex]!;
  const hasMultiple = images.length > 1;

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1));
  };

  return (
    <Card className="overflow-hidden p-0">
      <div
        role="region"
        aria-label="Eşya fotoğraf galerisi"
        className="relative aspect-[4/3] w-full bg-surface-muted"
      >
        <Image
          key={current.id}
          src={current.publicUrl}
          alt={current.altText}
          fill
          priority={safeIndex === 0}
          sizes="(max-width: 1024px) 100vw, 600px"
          unoptimized={current.publicUrl.startsWith("data:")}
          className="object-cover"
        />

        {hasMultiple ? (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Önceki fotoğraf"
              className="absolute top-1/2 left-3 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/90 text-foreground shadow-xs backdrop-blur-xs transition-colors hover:bg-surface"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Sonraki fotoğraf"
              className="absolute top-1/2 right-3 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/90 text-foreground shadow-xs backdrop-blur-xs transition-colors hover:bg-surface"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>

            <span
              aria-live="polite"
              className="absolute right-3 bottom-3 rounded-full border border-border bg-surface/90 px-2.5 py-1 text-xs font-semibold text-foreground backdrop-blur-xs"
            >
              {safeIndex + 1} / {images.length}
            </span>
          </>
        ) : null}
      </div>

      {hasMultiple ? (
        <div
          role="tablist"
          aria-label="Fotoğraf küçük önizlemeleri"
          className="flex gap-2 overflow-x-auto border-t border-border bg-surface p-3"
        >
          {images.map((img, idx) => {
            const selected = idx === safeIndex;
            return (
              <button
                key={img.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-label={`Fotoğraf ${idx + 1}: ${img.altText}`}
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  "relative h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-all",
                  selected
                    ? "border-primary ring-2 ring-primary/30"
                    : "border-transparent opacity-75 hover:opacity-100",
                )}
              >
                <Image
                  src={img.publicUrl}
                  alt={img.altText}
                  fill
                  sizes="80px"
                  unoptimized={img.publicUrl.startsWith("data:")}
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>
      ) : null}
    </Card>
  );
}
