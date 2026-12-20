import type { BorrowRequestStatusValue } from "@/lib/validations/enums";

export interface BookedDateRange {
  startDateIso: string;
  endDateIso: string;
  status: BorrowRequestStatusValue;
}

/**
 * Takvimi kilitleyen (çakışmaya izin verilmeyen) talep durumları.
 * PENDING talepler henüz onaylanmadığı için takvimi sert kilitlemez;
 * ancak bir talep APPROVED olduğunda o tarih aralığı kilitlenir ve
 * çakışan başka bir talep onaylanamaz veya yeni talep açılamaz.
 */
export const BLOCKING_REQUEST_STATUSES: readonly BorrowRequestStatusValue[] = [
  "APPROVED",
  "HANDED_OVER",
  "OVERDUE",
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Bir tarihi UTC gece yarısına (YYYY-MM-DDT00:00:00.000Z) normalize eder.
 * Saat dilimi kaymalarının takvim çakışmalarında off-by-one hatası üretmesini önler.
 */
export function normalizeToUtcDay(input: Date | string): Date {
  if (typeof input === "string") {
    const isoDatePrefix = input.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDatePrefix)) {
      const parts = isoDatePrefix.split("-").map(Number);
      const y = parts[0] ?? 1970;
      const m = parts[1] ?? 1;
      const d = parts[2] ?? 1;
      return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
    }
  }
  const parsed = input instanceof Date ? input : new Date(input);
  return new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
      0,
      0,
      0,
      0,
    ),
  );
}

export function toIsoDateKey(input: Date | string): string {
  return normalizeToUtcDay(input).toISOString().slice(0, 10);
}

/**
 * İki tarih aralığının gün bazında (başlangıç ve bitiş dahil) çakışıp çakışmadığını kontrol eder.
 */
export function doDateRangesOverlap(
  aStart: Date | string,
  aEnd: Date | string,
  bStart: Date | string,
  bEnd: Date | string,
): boolean {
  const startA = normalizeToUtcDay(aStart).getTime();
  const endA = normalizeToUtcDay(aEnd).getTime();
  const startB = normalizeToUtcDay(bStart).getTime();
  const endB = normalizeToUtcDay(bEnd).getTime();

  return startA <= endB && startB <= endA;
}

export function calculateBorrowDays(
  startDate: Date | string,
  endDate: Date | string,
): number {
  const start = normalizeToUtcDay(startDate).getTime();
  const end = normalizeToUtcDay(endDate).getTime();
  return Math.floor((end - start) / DAY_MS) + 1;
}

export function findConflictingRanges(
  candidateStart: Date | string,
  candidateEnd: Date | string,
  bookedRanges: readonly BookedDateRange[],
): BookedDateRange[] {
  return bookedRanges.filter(
    (range) =>
      BLOCKING_REQUEST_STATUSES.includes(range.status) &&
      doDateRangesOverlap(
        candidateStart,
        candidateEnd,
        range.startDateIso,
        range.endDateIso,
      ),
  );
}

export interface DateRangeValidationResult {
  valid: boolean;
  days: number;
  error?: string;
  conflicts: BookedDateRange[];
}

export function validateBorrowDateRange(params: {
  startDate: Date | string;
  endDate: Date | string;
  maxBorrowDays: number;
  bookedRanges: readonly BookedDateRange[];
  today?: Date | string;
}): DateRangeValidationResult {
  const start = normalizeToUtcDay(params.startDate);
  const end = normalizeToUtcDay(params.endDate);
  const today = normalizeToUtcDay(params.today ?? new Date());

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return {
      valid: false,
      days: 0,
      error: "Lütfen geçerli bir başlangıç ve iade tarihi seçin.",
      conflicts: [],
    };
  }

  if (start.getTime() < today.getTime()) {
    return {
      valid: false,
      days: 0,
      error: "Başlangıç tarihi bugünden önceki bir gün olamaz.",
      conflicts: [],
    };
  }

  if (end.getTime() < start.getTime()) {
    return {
      valid: false,
      days: 0,
      error: "İade tarihi başlangıç tarihinden önce olamaz.",
      conflicts: [],
    };
  }

  const days = calculateBorrowDays(start, end);
  if (days > params.maxBorrowDays) {
    return {
      valid: false,
      days,
      error: `Bu eşya en fazla ${params.maxBorrowDays} gün ödünç alınabilir (seçilen: ${days} gün).`,
      conflicts: [],
    };
  }

  const conflicts = findConflictingRanges(start, end, params.bookedRanges);
  if (conflicts.length > 0) {
    return {
      valid: false,
      days,
      error:
        "Seçtiğiniz tarih aralığı mevcut onaylı/teslim edilmiş bir paylaşımla çakışıyor. Lütfen müsait günleri seçin.",
      conflicts,
    };
  }

  return {
    valid: true,
    days,
    conflicts: [],
  };
}

export interface CalendarDayCell {
  dateKey: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isPast: boolean;
  isBooked: boolean;
  isToday: boolean;
  isSelectedStart: boolean;
  isSelectedEnd: boolean;
  isInSelectedRange: boolean;
}

export const TURKISH_WEEKDAYS_SHORT = [
  "Pzt",
  "Sal",
  "Çar",
  "Per",
  "Cum",
  "Cmt",
  "Paz",
] as const;

export const TURKISH_MONTH_NAMES = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const;

/**
 * Pazartesi başlangıçlı aylık takvim hücrelerini oluşturur (6 hafta x 7 gün = 42 hücre).
 */
export function buildMonthCalendarGrid(params: {
  year: number;
  monthIndex: number; // 0-11
  bookedRanges: readonly BookedDateRange[];
  selectedStartKey: string | null;
  selectedEndKey: string | null;
  today?: Date | string;
}): CalendarDayCell[] {
  const { year, monthIndex, bookedRanges, selectedStartKey, selectedEndKey } =
    params;
  const todayDate = normalizeToUtcDay(params.today ?? new Date());
  const todayKey = toIsoDateKey(todayDate);

  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  // Pazartesi = 0 ... Pazar = 6
  const mondayOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const gridStart = new Date(
    Date.UTC(year, monthIndex, 1 - mondayOffset, 0, 0, 0, 0),
  );

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cellDate = new Date(gridStart.getTime() + i * DAY_MS);
    const dateKey = toIsoDateKey(cellDate);
    const inCurrentMonth = cellDate.getUTCMonth() === monthIndex;
    const isPast = cellDate.getTime() < todayDate.getTime();
    const isBooked = bookedRanges.some(
      (range) =>
        BLOCKING_REQUEST_STATUSES.includes(range.status) &&
        doDateRangesOverlap(
          dateKey,
          dateKey,
          range.startDateIso,
          range.endDateIso,
        ),
    );
    const isSelectedStart = Boolean(
      selectedStartKey && dateKey === selectedStartKey,
    );
    const isSelectedEnd = Boolean(selectedEndKey && dateKey === selectedEndKey);
    const isInSelectedRange = Boolean(
      selectedStartKey &&
        selectedEndKey &&
        dateKey > selectedStartKey &&
        dateKey < selectedEndKey,
    );

    cells.push({
      dateKey,
      dayOfMonth: cellDate.getUTCDate(),
      inCurrentMonth,
      isPast,
      isBooked,
      isToday: dateKey === todayKey,
      isSelectedStart,
      isSelectedEnd,
      isInSelectedRange,
    });
  }

  return cells;
}

export function formatTurkishDateShort(isoOrKey: string): string {
  const normalized = normalizeToUtcDay(isoOrKey);
  const day = normalized.getUTCDate();
  const month = TURKISH_MONTH_NAMES[normalized.getUTCMonth()];
  const year = normalized.getUTCFullYear();
  return `${day} ${month} ${year}`;
}
