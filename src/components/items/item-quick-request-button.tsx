"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  Compass,
  HandHeart,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SafeUserText } from "@/components/ui/safe-text";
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
}

function getDefaultDateInput(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString().slice(0, 10);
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
}: ItemQuickRequestButtonProps) {
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState(() => getDefaultDateInput(1));
  const [endDate, setEndDate] = useState(() =>
    getDefaultDateInput(Math.min(3, Math.max(1, maxBorrowDays))),
  );
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submittedDraft, setSubmittedDraft] = useState(false);

  if (isOwner) {
    return null;
  }

  if (status !== "AVAILABLE") {
    return (
      <div className="space-y-3 rounded-xl border border-status-warning-border bg-status-warning-bg/70 p-4 text-xs text-status-warning-fg">
        <p className="font-semibold">
          {status === "BORROWED"
            ? "Bu eşya şu anda başka bir komşuda ödünçte."
            : status === "RESERVED"
              ? "Bu eşya şu anda başka bir komşu için rezerve edildi."
              : "Bu eşya şu anda paylaşıma kapalı."}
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
      ? "Hızlı Paylaşım Talebi Gönder"
      : "Hızlı Ödünç Talebi Gönder";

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

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setFormError("Lütfen geçerli başlangıç ve iade tarihleri seçin.");
      return;
    }
    if (end < start) {
      setFormError("İade tarihi başlangıç tarihinden önce olamaz.");
      return;
    }
    const diffDays =
      Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (diffDays > maxBorrowDays) {
      setFormError(
        `Bu eşya için maksimum ödünç süresi ${maxBorrowDays} gündür (seçilen: ${diffDays} gün).`,
      );
      return;
    }

    setSubmittedDraft(true);
  };

  return (
    <>
      <Button
        type="button"
        className="w-full"
        onClick={() => {
          setSubmittedDraft(false);
          setFormError(null);
          setOpen(true);
        }}
      >
        <HandHeart className="h-4 w-4" aria-hidden="true" />
        <span>{ctaLabel}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{ctaLabel}</DialogTitle>
            <DialogDescription>
              <SafeUserText
                text={`${ownerDisplayName} komşunuzun "${itemTitle}" ilanı için kullanım tarihlerinizi belirleyin.`}
                allowNewlines={false}
                maxLength={180}
              />
            </DialogDescription>
          </DialogHeader>

          {submittedDraft ? (
            <div className="space-y-4 py-2">
              <div className="flex items-start gap-3 rounded-xl border border-status-success-border bg-status-success-bg p-4 text-xs text-status-success-fg">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-bold">Talep ön hazırlığınız doğrulandı!</p>
                  <p>
                    Seçilen aralık: <strong>{startDate}</strong> –{" "}
                    <strong>{endDate}</strong>. Ödünç takvimi ve teslim onay
                    akışı (Faz 7) devreye alındığında talebiniz doğrudan{" "}
                    <strong>{ownerDisplayName}</strong> komşunuza iletilecektir.
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button type="button" onClick={() => setOpen(false)}>
                  Tamam
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="quick-request-start"
                    className="text-xs font-semibold text-foreground"
                  >
                    Başlangıç Tarihi
                  </label>
                  <Input
                    id="quick-request-start"
                    type="date"
                    value={startDate}
                    min={getDefaultDateInput(0)}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="quick-request-end"
                    className="text-xs font-semibold text-foreground"
                  >
                    İade Tarihi (En fazla {maxBorrowDays} gün)
                  </label>
                  <Input
                    id="quick-request-end"
                    type="date"
                    value={endDate}
                    min={startDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                  />
                </div>
              </div>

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
                  Buluşma noktası yalnızca ilan sahibi talebinizi onayladıktan
                  sonra uygulama içi mesajlaşmada paylaşılır.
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
                <Button type="submit">
                  <CalendarClock className="h-4 w-4" aria-hidden="true" />
                  <span>Talebi Hazırla</span>
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
