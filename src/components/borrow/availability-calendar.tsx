"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Info } from "lucide-react";
import {
  buildMonthCalendarGrid,
  formatTurkishDateShort,
  TURKISH_MONTH_NAMES,
  TURKISH_WEEKDAYS_SHORT,
  validateBorrowDateRange,
  type BookedDateRange,
} from "@/lib/borrow/calendar-utils";
import { cn } from "@/lib/utils";

export interface AvailabilityCalendarProps {
  bookedRanges: readonly BookedDateRange[];
  maxBorrowDays: number;
  selectedStart: string | null;
  selectedEnd: string | null;
  onSelectRange: (startKey: string | null, endKey: string | null) => void;
  readOnly?: boolean;
}

export function AvailabilityCalendar({
  bookedRanges,
  maxBorrowDays,
  selectedStart,
  selectedEnd,
  onSelectRange,
  readOnly = false,
}: AvailabilityCalendarProps) {
  const initialDate = useMemo(() => {
    if (selectedStart && /^\d{4}-\d{2}-\d{2}$/.test(selectedStart)) {
      const parts = selectedStart.split("-").map(Number);
      const y = parts[0];
      const m = parts[1];
      if (y !== undefined && m !== undefined) {
        return { year: y, monthIndex: m - 1 };
      }
    }
    const now = new Date();
    return { year: now.getUTCFullYear(), monthIndex: now.getUTCMonth() };
  }, [selectedStart]);

  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonthIndex, setViewMonthIndex] = useState(initialDate.monthIndex);

  const cells = useMemo(
    () =>
      buildMonthCalendarGrid({
        year: viewYear,
        monthIndex: viewMonthIndex,
        bookedRanges,
        selectedStartKey: selectedStart,
        selectedEndKey: selectedEnd,
      }),
    [viewYear, viewMonthIndex, bookedRanges, selectedStart, selectedEnd],
  );

  const rangeValidation = useMemo(() => {
    if (!selectedStart || !selectedEnd) {
      return null;
    }
    return validateBorrowDateRange({
      startDate: selectedStart,
      endDate: selectedEnd,
      maxBorrowDays,
      bookedRanges,
    });
  }, [selectedStart, selectedEnd, maxBorrowDays, bookedRanges]);

  const goToPreviousMonth = () => {
    if (viewMonthIndex === 0) {
      setViewYear((y) => y - 1);
      setViewMonthIndex(11);
    } else {
      setViewMonthIndex((m) => m - 1);
    }
  };

  const goToNextMonth = () => {
    if (viewMonthIndex === 11) {
      setViewYear((y) => y + 1);
      setViewMonthIndex(0);
    } else {
      setViewMonthIndex((m) => m + 1);
    }
  };

  const handleDayClick = (dateKey: string) => {
    if (readOnly) return;

    // Yeni seçim başlat veya bitiş tarihini belirle
    if (!selectedStart || (selectedStart && selectedEnd && selectedStart !== selectedEnd)) {
      onSelectRange(dateKey, dateKey);
      return;
    }

    if (dateKey < selectedStart) {
      onSelectRange(dateKey, dateKey);
      return;
    }

    onSelectRange(selectedStart, dateKey);
  };

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-bold text-foreground">
            {TURKISH_MONTH_NAMES[viewMonthIndex]} {viewYear}
          </h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goToPreviousMonth}
            aria-label="Önceki ay"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goToNextMonth}
            aria-label="Sonraki ay"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Haftanın Günleri */}
      <div
        role="row"
        className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-muted-foreground"
      >
        {TURKISH_WEEKDAYS_SHORT.map((day) => (
          <div key={day} role="columnheader" className="py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Takvim Izgarası */}
      <div
        role="grid"
        aria-label={`${TURKISH_MONTH_NAMES[viewMonthIndex]} ${viewYear} müsaitlik takvimi`}
        className="grid grid-cols-7 gap-1"
      >
        {cells.map((cell) => {
          const disabled = readOnly || cell.isPast || cell.isBooked;
          const isEndpoint = cell.isSelectedStart || cell.isSelectedEnd;

          return (
            <button
              key={cell.dateKey}
              type="button"
              disabled={disabled}
              onClick={() => handleDayClick(cell.dateKey)}
              aria-pressed={isEndpoint || cell.isInSelectedRange}
              aria-label={`${formatTurkishDateShort(cell.dateKey)}${
                cell.isBooked
                  ? " - Dolu / Rezerve"
                  : cell.isPast
                    ? " - Geçmiş tarih"
                    : " - Müsait"
              }`}
              className={cn(
                "relative flex h-9 w-full items-center justify-center rounded-xl text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                !cell.inCurrentMonth && "opacity-45",
                cell.isBooked &&
                  "cursor-not-allowed border border-status-danger-border bg-status-danger-bg text-status-danger-fg line-through",
                !cell.isBooked &&
                  cell.isPast &&
                  "cursor-not-allowed bg-surface-muted/40 text-muted-foreground/60",
                !cell.isBooked &&
                  !cell.isPast &&
                  !isEndpoint &&
                  !cell.isInSelectedRange &&
                  "border border-transparent bg-surface text-foreground hover:border-primary/40 hover:bg-surface-muted",
                cell.isInSelectedRange &&
                  !cell.isBooked &&
                  "bg-primary/15 text-primary font-bold",
                isEndpoint &&
                  !cell.isBooked &&
                  "bg-primary text-primary-foreground shadow-xs",
                cell.isToday &&
                  !isEndpoint &&
                  "ring-1 ring-primary ring-offset-1 ring-offset-surface",
              )}
            >
              <span>{cell.dayOfMonth}</span>
            </button>
          );
        })}
      </div>

      {/* Okunabilir Renk Açıklaması (Legend) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-2.5 text-[11px] font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-sm bg-primary"
          />
          Seçili Aralık
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-sm border border-status-danger-border bg-status-danger-bg"
          />
          Dolu / Rezerve
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-sm border border-border bg-surface"
          />
          Müsait
        </span>
      </div>

      {/* Seçilen Aralık Özeti / Çakışma Uyarısı */}
      {!readOnly && selectedStart && selectedEnd ? (
        <div
          role={rangeValidation && !rangeValidation.valid ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2 rounded-xl border px-3 py-2 text-xs",
            rangeValidation && !rangeValidation.valid
              ? "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
              : "border-status-info-border bg-status-info-bg text-status-info-fg",
          )}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              {formatTurkishDateShort(selectedStart)} –{" "}
              {formatTurkishDateShort(selectedEnd)}
              {rangeValidation ? ` (${rangeValidation.days} gün)` : ""}
            </p>
            {rangeValidation && !rangeValidation.valid && rangeValidation.error ? (
              <p>{rangeValidation.error}</p>
            ) : (
              <p className="opacity-90">
                Başlangıç ve bitiş gününe tıklayarak aralığı değiştirebilirsiniz
                (en fazla {maxBorrowDays} gün).
              </p>
            )}
          </div>
        </div>
      ) : !readOnly ? (
        <p className="text-[11px] text-muted-foreground">
          Takvimden önce başlangıç, ardından iade gününü seçin (en fazla{" "}
          <strong>{maxBorrowDays} gün</strong>).
        </p>
      ) : null}
    </div>
  );
}
