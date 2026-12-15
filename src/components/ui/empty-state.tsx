import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SafeUserText } from "@/components/ui/safe-text";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  actionSlot?: React.ReactNode;
  className?: string;
}

/**
 * KOMŞU Yönlendirici Boş Durum (Empty State) Bileşeni (.cursor/rules/03-ux.mdc #3)
 * Server Components uyumludur; metinleri güvenli kaçışla render eder.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  actionHref,
  actionSlot,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-surface-muted/40 px-5 py-10 text-center",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-surface text-primary shadow-2xs"
      >
        <Icon className="h-6 w-6" />
      </span>

      <SafeUserText
        as="p"
        text={title}
        allowNewlines={false}
        maxLength={140}
        className="text-base font-semibold text-foreground"
      />

      <SafeUserText
        as="p"
        text={description}
        maxLength={320}
        className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm"
      />

      {actionLabel && actionHref ? (
        <div className="mt-5">
          <Button asChild size="sm">
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        </div>
      ) : null}

      {actionSlot ? <div className="mt-5">{actionSlot}</div> : null}
    </div>
  );
}
