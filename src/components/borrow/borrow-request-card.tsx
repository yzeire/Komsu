"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarRange,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Star,
  XCircle,
} from "lucide-react";
import {
  approveBorrowRequestAction,
  cancelBorrowRequestAction,
  confirmHandoverAction,
  confirmReturnAction,
  regenerateOneTimeCodeAction,
  rejectBorrowRequestAction,
} from "@/app/actions/borrow-actions";
import { BorrowStatusTimeline } from "@/components/borrow/borrow-status-timeline";
import { PostReturnReviewModal } from "@/components/reviews/post-return-review-modal";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { StatusBadge } from "@/components/ui/status-badge";
import type { BorrowRequestView } from "@/lib/borrow/borrow-service";
import { formatTurkishDateShort } from "@/lib/borrow/calendar-utils";
import type { OneTimeCodePhase } from "@/lib/borrow/handover-code";
import {
  BORROW_REQUEST_STATUS_BADGES,
  ITEM_CATEGORY_LABELS,
} from "@/lib/constants/status-badges";
import type { BorrowRequestStatusValue } from "@/lib/validations/enums";

type ActiveModal =
  | null
  | "APPROVE"
  | "REJECT"
  | "CANCEL"
  | "HANDOVER"
  | "RETURN";

export interface BorrowRequestCardProps {
  request: BorrowRequestView;
}

export function BorrowRequestCard({ request }: BorrowRequestCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [optimisticStatus, setOptimisticStatus] = useOptimistic<
    BorrowRequestStatusValue,
    BorrowRequestStatusValue
  >(request.status, (_current, next) => next);

  const [modal, setModal] = useState<ActiveModal>(null);
  const [noteInput, setNoteInput] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [revealedCode, setRevealedCode] = useState<{
    code: string;
    phase: OneTimeCodePhase;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(
    Boolean(request.hasReviewedByViewer),
  );

  const isLender = request.role === "LENDER";
  const statusMeta = BORROW_REQUEST_STATUS_BADGES[optimisticStatus];

  const openModal = (nextModal: ActiveModal) => {
    setActionError(null);
    setNoteInput("");
    setCodeInput("");
    setModal(nextModal);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      setCopiedCode(false);
    }
  };

  const handleApprove = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    startTransition(async () => {
      setOptimisticStatus("APPROVED");
      const result = await approveBorrowRequestAction({
        requestId: request.id,
        responseNote: noteInput || undefined,
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setModal(null);
      setActionSuccess(result.message);
      if (result.oneTimeCode && result.codePhase) {
        setRevealedCode({
          code: result.oneTimeCode,
          phase: result.codePhase,
        });
      }
      router.refresh();
    });
  };

  const handleReject = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    startTransition(async () => {
      setOptimisticStatus("REJECTED");
      const result = await rejectBorrowRequestAction({
        requestId: request.id,
        responseNote: noteInput || undefined,
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setModal(null);
      setActionSuccess(result.message);
      router.refresh();
    });
  };

  const handleCancel = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    startTransition(async () => {
      setOptimisticStatus("CANCELLED");
      const result = await cancelBorrowRequestAction({
        requestId: request.id,
        reasonNote: noteInput || undefined,
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setModal(null);
      setRevealedCode(null);
      setActionSuccess(result.message);
      router.refresh();
    });
  };

  const handleConfirmHandover = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    startTransition(async () => {
      setOptimisticStatus("HANDED_OVER");
      const result = await confirmHandoverAction({
        requestId: request.id,
        code: codeInput.trim(),
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setModal(null);
      setActionSuccess(result.message);
      if (result.oneTimeCode && result.codePhase) {
        setRevealedCode({
          code: result.oneTimeCode,
          phase: result.codePhase,
        });
      }
      router.refresh();
    });
  };

  const handleConfirmReturn = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    startTransition(async () => {
      setOptimisticStatus("RETURNED");
      const result = await confirmReturnAction({
        requestId: request.id,
        code: codeInput.trim(),
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setModal(null);
      setRevealedCode(null);
      setActionSuccess(result.message);
      if (!hasReviewed) {
        setReviewModalOpen(true);
      }
      router.refresh();
    });
  };

  const handleRegenerateCode = () => {
    setActionError(null);
    startTransition(async () => {
      const result = await regenerateOneTimeCodeAction({
        requestId: request.id,
      });

      if (!result.ok) {
        setActionError(result.message);
        return;
      }

      setActionSuccess(result.message);
      if (result.oneTimeCode && result.codePhase) {
        setRevealedCode({
          code: result.oneTimeCode,
          phase: result.codePhase,
        });
      }
      router.refresh();
    });
  };

  const canApprove =
    optimisticStatus === "PENDING" && isLender;
  const canReject =
    optimisticStatus === "PENDING" && isLender;
  const canCancel =
    (optimisticStatus === "PENDING" && !isLender) ||
    optimisticStatus === "APPROVED";
  const canConfirmHandover =
    optimisticStatus === "APPROVED" && !isLender;
  const canConfirmReturn =
    (optimisticStatus === "HANDED_OVER" || optimisticStatus === "OVERDUE") &&
    isLender;
  const canGenerateHandoverCode =
    optimisticStatus === "APPROVED" && isLender;
  const canGenerateReturnCode =
    (optimisticStatus === "HANDED_OVER" || optimisticStatus === "OVERDUE") &&
    !isLender;

  return (
    <Card className="space-y-4 p-5">
      {/* Üst Başlık ve Durum Rozeti */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                isLender
                  ? "bg-status-success-bg text-status-success-fg"
                  : "bg-status-info-bg text-status-info-fg"
              }`}
            >
              {isLender ? (
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isLender ? "Gelen Talep (Sahip)" : "Gönderdiğim Talep"}</span>
            </span>
            <span className="text-xs font-medium text-muted-foreground">
              {ITEM_CATEGORY_LABELS[request.itemCategory]}
            </span>
          </div>

          <h3 className="text-base font-bold tracking-tight text-foreground sm:text-lg">
            <Link
              href={`/ilan/${request.itemId}`}
              className="underline-offset-2 hover:text-primary hover:underline"
            >
              <SafeUserText
                text={request.itemTitle}
                allowNewlines={false}
                maxLength={140}
              />
            </Link>
          </h3>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              Komşu:{" "}
              <Link
                href={`/komsu/${request.counterpartId}`}
                className="font-semibold text-primary underline-offset-2 hover:underline"
              >
                <SafeUserText
                  text={request.counterpartDisplayName}
                  allowNewlines={false}
                  maxLength={60}
                />
              </Link>
              {request.counterpartNeighborhood
                ? ` (${request.counterpartNeighborhood})`
                : ""}
            </span>

            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <CalendarRange
                className="h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              {formatTurkishDateShort(request.startDateIso)} –{" "}
              {formatTurkishDateShort(request.endDateIso)} (
              {request.durationDays} gün)
            </span>
          </div>
        </div>

        <StatusBadge meta={statusMeta} />
      </div>

      {/* Adım Çubuğu (Timeline) */}
      <BorrowStatusTimeline
        status={optimisticStatus}
        createdAtIso={request.createdAtIso}
        handedOverAtIso={request.handedOverAtIso}
        returnedAtIso={request.returnedAtIso}
      />

      {/* Talep & Yanıt Notları */}
      {request.requestNote || request.responseNote ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {request.requestNote ? (
            <div className="rounded-xl border border-border bg-surface-muted/50 p-3 text-xs">
              <p className="font-semibold text-foreground">Talep Notu</p>
              <SafeUserText
                as="p"
                text={request.requestNote}
                maxLength={500}
                className="mt-1 text-muted-foreground"
              />
            </div>
          ) : null}
          {request.responseNote ? (
            <div className="rounded-xl border border-border bg-surface-muted/50 p-3 text-xs">
              <p className="font-semibold text-foreground">Yanıt / Durum Notu</p>
              <SafeUserText
                as="p"
                text={request.responseNote}
                maxLength={500}
                className="mt-1 text-muted-foreground"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Tek Kullanımlık 6 Haneli Kod Kartı (Sadece Kod Üretildiğinde Gösterilir) */}
      {revealedCode ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-primary/50 bg-primary/10 p-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>
                {revealedCode.phase === "handover"
                  ? "Tek Kullanımlık 6 Haneli Teslim Kodu"
                  : "Tek Kullanımlık 6 Haneli İade Kodu"}
              </span>
            </div>
            <p className="text-xs text-foreground">
              {revealedCode.phase === "handover"
                ? "Eşyayı teslim ederken bu kodu ödünç alan komşunuzla paylaşın."
                : "Eşyayı iade ederken bu kodu eşya sahibi komşunuzla paylaşın."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              aria-label="6 haneli doğrulama kodu"
              className="rounded-xl border border-primary/40 bg-surface px-4 py-2 font-mono text-xl font-extrabold tracking-[0.25em] text-foreground select-all"
            >
              {revealedCode.code}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleCopyCode(revealedCode.code)}
            >
              {copiedCode ? (
                <>
                  <Check className="h-4 w-4 text-status-success-fg" aria-hidden="true" />
                  <span>Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Kopyala</span>
                </>
              )}
            </Button>
          </div>
        </div>
      ) : null}

      {/* İşlem Mesajları */}
      {actionError ? (
        <p
          role="alert"
          className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
        >
          {actionError}
        </p>
      ) : null}

      {actionSuccess ? (
        <p
          role="status"
          className="rounded-xl border border-status-success-border bg-status-success-bg px-3 py-2 text-xs font-medium text-status-success-fg"
        >
          {actionSuccess}
        </p>
      ) : null}

      {/* Durum Makinesi Aksiyon Butonları */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          {canApprove ? (
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => openModal("APPROVE")}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Onayla ve Teslim Kodu Üret</span>
            </Button>
          ) : null}

          {canReject ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => openModal("REJECT")}
            >
              <XCircle className="h-4 w-4" aria-hidden="true" />
              <span>Reddet</span>
            </Button>
          ) : null}

          {canConfirmHandover ? (
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => openModal("HANDOVER")}
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Teslim Aldım (Kod Gir)</span>
            </Button>
          ) : null}

          {canConfirmReturn ? (
            <Button
              type="button"
              size="sm"
              disabled={isPending}
              onClick={() => openModal("RETURN")}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>İade Aldım (Kod Gir)</span>
            </Button>
          ) : null}

          {canGenerateHandoverCode || canGenerateReturnCode ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={handleRegenerateCode}
            >
              <RefreshCw
                className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>
                {canGenerateHandoverCode
                  ? "6 Haneli Teslim Kodu Üret"
                  : "6 Haneli İade Kodu Üret"}
              </span>
            </Button>
          ) : null}

          <Link
            href={`/mesajlar/${request.id}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground transition-colors duration-150 hover:border-primary/50 hover:bg-surface-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
          >
            <MessageCircle className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Sohbeti Aç</span>
          </Link>

          {optimisticStatus === "RETURNED" ? (
            hasReviewed ? (
              <span className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-status-success-border bg-status-success-bg px-3 py-1.5 text-xs font-semibold text-status-success-fg">
                <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                <span>Değerlendirildi</span>
              </span>
            ) : (
              <Button
                type="button"
                size="sm"
                onClick={() => setReviewModalOpen(true)}
              >
                <Star className="h-4 w-4" aria-hidden="true" />
                <span>Komşunu Değerlendir</span>
              </Button>
            )
          ) : null}
        </div>

        {canCancel ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => openModal("CANCEL")}
            className="text-status-danger-fg hover:bg-status-danger-bg"
          >
            <span>Talebi İptal Et</span>
          </Button>
        ) : null}
      </div>

      {/* Onay Diyaloğu */}
      <Dialog
        open={modal === "APPROVE"}
        onOpenChange={(open) => !open && setModal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ödünç Talebini Onayla</DialogTitle>
            <DialogDescription>
              Onayladığınızda tarih aralığı takvimde rezerve edilir ve tek
              kullanımlık 6 haneli teslim kodu üretilir.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleApprove} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`approve-note-${request.id}`}
                className="text-xs font-semibold text-foreground"
              >
                Buluşma / Teslim Notu (İsteğe Bağlı)
              </label>
              <textarea
                id={`approve-note-${request.id}`}
                rows={3}
                maxLength={500}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Örn: Cumartesi 11:00'de mahalle meydanında teslim edebilirim."
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModal(null)}
              >
                Vazgeç
              </Button>
              <Button type="submit" disabled={isPending}>
                Onayla ve Kodu Göster
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Ret Diyaloğu */}
      <Dialog
        open={modal === "REJECT"}
        onOpenChange={(open) => !open && setModal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ödünç Talebini Reddet</DialogTitle>
            <DialogDescription>
              Komşunuza bu tarihlerin neden uygun olmadığını kısaca
              belirtebilirsiniz.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReject} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`reject-note-${request.id}`}
                className="text-xs font-semibold text-foreground"
              >
                Kısa Açıklama (İsteğe Bağlı)
              </label>
              <textarea
                id={`reject-note-${request.id}`}
                rows={3}
                maxLength={500}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Örn: Bu hafta sonu şehir dışındayım, gelecek hafta müsait olabilirim."
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModal(null)}
              >
                Vazgeç
              </Button>
              <Button type="submit" variant="destructive" disabled={isPending}>
                Talebi Reddet
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* İptal Diyaloğu */}
      <Dialog
        open={modal === "CANCEL"}
        onOpenChange={(open) => !open && setModal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ödünç Talebini İptal Et</DialogTitle>
            <DialogDescription>
              İptal edilen talep kalıcı olarak kapatılır ve eşya takvimi diğer
              komşular için yeniden açılır.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCancel} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`cancel-note-${request.id}`}
                className="text-xs font-semibold text-foreground"
              >
                İptal Nedeni (İsteğe Bağlı)
              </label>
              <textarea
                id={`cancel-note-${request.id}`}
                rows={2}
                maxLength={500}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Örn: Planım değişti, teşekkür ederim."
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModal(null)}
              >
                Vazgeç
              </Button>
              <Button type="submit" variant="destructive" disabled={isPending}>
                İptal Etmeyi Onayla
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Teslim Alma (6 Haneli Kod) Diyaloğu */}
      <Dialog
        open={modal === "HANDOVER"}
        onOpenChange={(open) => !open && setModal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Teslim Almayı 6 Haneli Kodla Onayla</DialogTitle>
            <DialogDescription>
              Eşya sahibi komşunuzun paylaştığı tek kullanımlık 6 haneli teslim
              kodunu girin. Doğrulandığında iade için yeni kodunuz
              oluşturulacaktır.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmHandover} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`handover-code-${request.id}`}
                className="text-xs font-semibold text-foreground"
              >
                6 Haneli Teslim Kodu
              </label>
              <Input
                id={`handover-code-${request.id}`}
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="Örn: 482915"
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="text-center font-mono text-lg font-bold tracking-[0.3em]"
                required
              />
            </div>
            {actionError ? (
              <p
                role="alert"
                className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
              >
                {actionError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModal(null)}
              >
                Vazgeç
              </Button>
              <Button
                type="submit"
                disabled={isPending || codeInput.length !== 6}
              >
                Teslim Almayı Onayla
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* İade Alma (6 Haneli Kod) Diyaloğu */}
      <Dialog
        open={modal === "RETURN"}
        onOpenChange={(open) => !open && setModal(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>İadeyi 6 Haneli Kodla Onayla</DialogTitle>
            <DialogDescription>
              Eşyayı teslim aldıktan sonra ödünç alan komşunuzun paylaştığı tek
              kullanımlık 6 haneli iade kodunu girin.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReturn} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`return-code-${request.id}`}
                className="text-xs font-semibold text-foreground"
              >
                6 Haneli İade Kodu
              </label>
              <Input
                id={`return-code-${request.id}`}
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                placeholder="Örn: 739104"
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="text-center font-mono text-lg font-bold tracking-[0.3em]"
                required
              />
            </div>
            {actionError ? (
              <p
                role="alert"
                className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
              >
                {actionError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModal(null)}
              >
                Vazgeç
              </Button>
              <Button
                type="submit"
                disabled={isPending || codeInput.length !== 6}
              >
                İadeyi Tamamla
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* İade Sonrası 3 Saniyelik Nazik Değerlendirme Modalı */}
      <PostReturnReviewModal
        open={reviewModalOpen}
        onOpenChange={setReviewModalOpen}
        borrowRequestId={request.id}
        itemTitle={request.itemTitle}
        counterpartDisplayName={request.counterpartDisplayName}
        onSubmitted={() => setHasReviewed(true)}
      />
    </Card>
  );
}
