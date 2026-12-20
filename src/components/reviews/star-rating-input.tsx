"use client";

import { useState } from "react";
import { Star } from "lucide-react";

const RATING_LABELS_TR: Record<number, string> = {
  1: "Olumsuz deneyim",
  2: "Geliştirilmeli",
  3: "İyi",
  4: "Çok iyi",
  5: "Harika komşuluk!",
};

export interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
  label?: string;
}

export function StarRatingInput({
  value,
  onChange,
  disabled = false,
  label = "Komşuluk puanı",
}: StarRatingInputProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const activeValue = hovered ?? value;

  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label={label}
        className="flex items-center justify-center gap-1.5"
        onMouseLeave={() => setHovered(null)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const isFilled = star <= activeValue;
          const isChecked = star === value;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={isChecked}
              aria-label={`${star} yıldız — ${RATING_LABELS_TR[star]}`}
              disabled={disabled}
              onMouseEnter={() => setHovered(star)}
              onFocus={() => setHovered(star)}
              onBlur={() => setHovered(null)}
              onClick={() => onChange(star)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl transition-transform duration-150 hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
            >
              <Star
                className={`h-8 w-8 transition-colors duration-150 ${
                  isFilled
                    ? "fill-accent text-accent"
                    : "fill-transparent text-muted-foreground/45"
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
      <p className="text-center text-xs font-semibold text-foreground">
        {activeValue} / 5 — {RATING_LABELS_TR[activeValue] ?? "Puan seçin"}
      </p>
    </div>
  );
}
