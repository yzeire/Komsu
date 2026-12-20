"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Compass,
  HandHeart,
  ShieldCheck,
} from "lucide-react";
import { createBorrowRequestAction } from "@/app/actions/borrow-actions";
import { AvailabilityCalendar } from "@/components/borrow/availability-calendar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SafeUserText } from "@/components/ui/safe-text";
import {
  formatTurkishDateShort,
  validateBorrowDateRange,
  type BookedDateRange,
} from "@/lib/borrow/calendar-utils";
import type {
  ItemSharingTypeValue,
  ItemStatusValue,
} from "@/lib/validations/enums";

export interface ItemQuickRequestButtonProps {
  itemId: string;
  itemTitle: string;
  ownerDisplayName: string;
  status: ItemStatusValue;
  sharingType: ItemSharingTypeValue;
  maxBorrowDays: number;
  isAuthenticated: boolean;
  isOwner: boolean;
  bookedRanges?: readonly BookedDateRange[];
}

export function ItemQuickRequestButton({
  itemId,
  itemTitle,
  ownerDisplayName,
  status,
  sharingType,
  maxBorrowDays,
  isAuthenticated,
  isOwner,
  bookedRanges = [],
}: ItemQuickRequestButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<{
    startDateIso: string;
    endDateIso: string;
    message: string;
  } | null>(null);

  if (isOwner) {
    return null;
  }

  if (status === "PAUSED" || status === "ARCHIVED") {
    return (
      <div className="space-y-3 rounded-xl border border-status-warning-border bg-status-warning-bg/70 p-4 text-xs text-status-warning-fg">
        <p className="font-semibold">
          Bu eşya şu anda paylaşıma kapalı durumda.
        </p>
        <Button asChild variant="outline" size="sm" className="w-full">
          <Link href="/kesfet">
            <Compass className="h-4 w-4" aria-hidden="true" />
            <span>Yakın Çevrede Benzer Eşyaları Keşfet</span>
          </Link>
        </Button>
      </div>
    );
  }

  const ctaLabel =
    sharingType === "GIFT"
      ? "Paylaşım Talebi Gönder"
      : status === "AVAILABLE"
        ? "Takvimden Ödünç Talebi Gönder"
        : "Müsait Günler İçin Talep Gönder";

  if (!isAuthenticated) {
    return (
      <Button asChild className="w-full">
        <Link href={`/giris?next=${encodeURIComponent(`/ilan/${itemId}`)}`}>
          <HandHeart className="h-4 w-4" aria-hidden="true" />
          <span>{ctaLabel}</span>
        </Link>
      </Button>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!startDate || !endDate) {
      setFormError(
        "Lütfen müsaitlik takviminden başlangıç ve iade tarihlerini seçin.",
      );
      return;
    }

    const clientCheck = validateBorrowDateRange({
      startDate,
      endDate,
      maxBorrowDays,
      bookedRanges,
    });
    if (!clientCheck.valid) {
      setFormError(
        clientCheck.error ?? "Seçilen tarih aralığı uygun görünmüyor.",
      );
      return;
    }

    startTransition(async () => {
      const result = await createBorrowRequestAction({
        itemId,
        startDate,
        endDate,
        requestNote: note.trim() || undefined,
      });

      if (!result.ok) {
        setFormError(result.message);
        return;
      }

      setSubmittedRequest({
        startDateIso: startDate,
        endDateIso: endDate,
        message: result.message,
      });
      router.refresh();
    });
  };

  return (
    <>
      <Button
        type="button"
        className="w-full"
        onClick={() => {
          setSubmittedRequest(null);
          setFormError(null);
          setOpen(true);
        }}
      >
        <HandHeart className="h-4 w-4" aria-hidden="true" />
        <span>{ctaLabel}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{ctaLabel}</DialogTitle>
            <DialogDescription>
              <SafeUserText
                text={`${ownerDisplayName} komşunuzun "${itemTitle}" ilanı için müsait tarihleri seçin.`}
                allowNewlines={false}
                maxLength={180}
              />
            </DialogDescription>
          </DialogHeader>

          {submittedRequest ? (
            <div className="space-y-4 py-2">
              <div className="flex items-start gap-3 rounded-xl border border-status-success-border bg-status-success-bg p-4 text-xs text-status-success-fg">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <p className="font-bold">Ödünç talebiniz gönderildi!</p>
                  <p>
                    Seçilen aralık:{" "}
                    <strong>
                      {formatTurkishDateShort(submittedRequest.startDateIso)}
                    </strong>{" "}
                    –{" "}
                    <strong>
                      {formatTurkishDateShort(submittedRequest.endDateIso)}
                    </strong>
                    .
                  </p>
                  <p>{submittedRequest.message}</p>
                </div>
              </div>
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  İlana Dön
                </Button>
                <Button asChild>
                  <Link href="/talepler" onClick={() => setOpen(false)}>
                    <span>Taleplerimi Gör</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <AvailabilityCalendar
                bookedRanges={bookedRanges}
                maxBorrowDays={maxBorrowDays}
                selectedStart={startDate}
                selectedEnd={endDate}
                onSelectRange={(nextStart, nextEnd) => {
                  setStartDate(nextStart);
                  setEndDate(nextEnd);
                  setFormError(null);
                }}
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="quick-request-note"
                  className="text-xs font-semibold text-foreground"
                >
                  Komşunuza Kısa Not (İsteğe Bağlı)
                </label>
                <textarea
                  id="quick-request-note"
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Merhaba komşum, hafta sonu için ödünç alabilir miyim?"
                  className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                />
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-border bg-surface-muted/60 p-3 text-xs text-muted-foreground">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Onay sonrasında teslim ve iade anı tek kullanımlık 6 haneli
                  güvenlik koduyla karşılıklı doğrulanır.
                </span>
              </div>

              {formError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
                >
                  {formError}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || !startDate || !endDate}
                >
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isPending ? "Gönderiliyor..." : "Ödünç Talebini Gönder"}
                  </span>
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
