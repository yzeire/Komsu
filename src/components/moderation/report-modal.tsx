"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Flag, ShieldAlert } from "lucide-react";
import { submitReportAction } from "@/app/actions/moderation-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { REPORT_REASON_LABELS } from "@/lib/constants/status-badges";
import {
  REPORT_REASONS,
  type ReportReasonValue,
} from "@/lib/validations/enums";

export interface ReportButtonModalProps {
  targetLabel: string;
  reportedItemId?: string;
  reportedUserId?: string;
  borrowRequestId?: string;
  reportedMessageId?: string;
  defaultReason?: ReportReasonValue;
  buttonLabel?: string;
  compact?: boolean;
}

/**
 * İlan, kullanıcı veya mesaj için tasarım sistemiyle uyumlu güvenlik raporlama modalı.
 */
export function ReportButtonModal({
  targetLabel,
  reportedItemId,
  reportedUserId,
  borrowRequestId,
  reportedMessageId,
  defaultReason = "INAPPROPRIATE_CONTENT",
  buttonLabel = "Bildir",
  compact = false,
}: ReportButtonModalProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [reason, setReason] = useState<ReportReasonValue>(defaultReason);
  const [details, setDetails] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleOpen = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setDetails("");
    setReason(defaultReason);
    setOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    startTransition(async () => {
      const result = await submitReportAction({
        reportedItemId,
        reportedUserId,
        borrowRequestId,
        reportedMessageId,
        reason,
        details: details.trim(),
      });

      if (!result.ok) {
        setErrorMsg(result.message);
        return;
      }

      setSuccessMsg(result.message);
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size={compact ? "sm" : "default"}
        onClick={handleOpen}
        aria-label={`${targetLabel} hakkında güvenlik bildirimi gönder`}
        className="text-muted-foreground hover:bg-status-danger-bg hover:text-status-danger-fg"
      >
        <Flag className="h-4 w-4" aria-hidden="true" />
        <span>{buttonLabel}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <div className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-status-warning-bg px-3 py-1 text-xs font-semibold text-status-warning-fg">
              <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Topluluk Güvenliği Bildirimi</span>
            </div>
            <DialogTitle>{targetLabel} Hakkında Bildirim</DialogTitle>
            <DialogDescription>
              Bildiriminiz gizli tutulur ve KOMŞU moderasyon ekibi tarafından
              öncelikli olarak incelenir.
            </DialogDescription>
          </DialogHeader>

          {successMsg ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-success-bg text-status-success-fg">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-foreground">{successMsg}</p>
              <DialogFooter>
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => setOpen(false)}
                >
                  Tamam
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="report-reason-select"
                  className="text-xs font-semibold text-foreground"
                >
                  Bildirim Nedeni
                </label>
                <select
                  id="report-reason-select"
                  value={reason}
                  disabled={isPending}
                  onChange={(e) =>
                    setReason(e.target.value as ReportReasonValue)
                  }
                  className="min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {REPORT_REASONS.map((key) => (
                    <option key={key} value={key}>
                      {REPORT_REASON_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="report-details-textarea"
                  className="text-xs font-semibold text-foreground"
                >
                  Kısa Açıklama (En az 15 karakter)
                </label>
                <textarea
                  id="report-details-textarea"
                  rows={4}
                  minLength={15}
                  maxLength={1500}
                  required
                  value={details}
                  disabled={isPending}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Yaşadığınız durumu veya topluluk kurallarına aykırı bulduğunuz detayı kısaca açıklayın..."
                  className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
                />
                <p className="text-[11px] text-muted-foreground">
                  {details.trim().length} / 1500 karakter
                </p>
              </div>

              {errorMsg ? (
                <p
                  role="alert"
                  className="rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-medium text-status-danger-fg"
                >
                  {errorMsg}
                </p>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setOpen(false)}
                >
                  Vazgeç
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={isPending || details.trim().length < 15}
                >
                  {isPending ? "Gönderiliyor..." : "Bildirimi Gönder"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
