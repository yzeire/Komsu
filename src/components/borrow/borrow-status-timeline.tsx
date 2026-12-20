import {
  AlertTriangle,
  Ban,
  Check,
  Clock,
  XCircle,
} from "lucide-react";
import {
  BORROW_TIMELINE_STEPS,
  getTimelineStepIndex,
} from "@/lib/borrow/state-machine";
import { cn } from "@/lib/utils";
import type { BorrowRequestStatusValue } from "@/lib/validations/enums";

export interface BorrowStatusTimelineProps {
  status: BorrowRequestStatusValue;
  createdAtIso?: string | null;
  handedOverAtIso?: string | null;
  returnedAtIso?: string | null;
}

function formatTimeBadge(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

export function BorrowStatusTimeline({
  status,
  createdAtIso,
  handedOverAtIso,
  returnedAtIso,
}: BorrowStatusTimelineProps) {
  if (status === "REJECTED" || status === "CANCELLED") {
    const isRejected = status === "REJECTED";
    return (
      <div
        role="status"
        className={cn(
          "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium",
          isRejected
            ? "border-status-danger-border bg-status-danger-bg text-status-danger-fg"
            : "border-status-neutral-border bg-status-neutral-bg text-status-neutral-fg",
        )}
      >
        {isRejected ? (
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>
          {isRejected
            ? "Bu paylaşım talebi eşya sahibi tarafından reddedildi."
            : "Bu paylaşım talebi teslim öncesinde iptal edildi."}
        </span>
      </div>
    );
  }

  const activeIndex = getTimelineStepIndex(status);

  const stepTimestamps: Record<string, string | null> = {
    PENDING: formatTimeBadge(createdAtIso),
    APPROVED: null,
    HANDED_OVER: formatTimeBadge(handedOverAtIso),
    RETURNED: formatTimeBadge(returnedAtIso),
  };

  return (
    <div className="space-y-2.5">
      {status === "OVERDUE" ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs font-semibold text-status-danger-fg"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Planlanan iade tarihi geçti. Lütfen komşunuzla iletişime geçip 6
            haneli iade koduyla teslimatı tamamlayın.
          </span>
        </div>
      ) : null}

      <ol
        aria-label="Paylaşım süreci adım çubuğu"
        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {BORROW_TIMELINE_STEPS.map((step, index) => {
          const isCompleted =
            status === "RETURNED" ? true : index < activeIndex;
          const isCurrent = status !== "RETURNED" && index === activeIndex;
          const ts = stepTimestamps[step.key];

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? "step" : undefined}
              className={cn(
                "flex flex-col gap-1 rounded-xl border p-2.5 transition-colors",
                isCompleted
                  ? "border-status-success-border bg-status-success-bg/70 text-status-success-fg"
                  : isCurrent
                    ? "border-primary/60 bg-primary/10 text-foreground"
                    : "border-border bg-surface-muted/40 text-muted-foreground",
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                    isCompleted
                      ? "bg-status-success-fg text-white"
                      : isCurrent
                        ? "bg-primary text-primary-foreground"
                        : "bg-border text-muted-foreground",
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3 w-3" />
                  ) : isCurrent ? (
                    <Clock className="h-3 w-3" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="truncate text-xs font-bold">{step.title}</span>
              </div>
              <p className="text-[11px] leading-snug opacity-85">
                {ts ?? step.shortDescription}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
