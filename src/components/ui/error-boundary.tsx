"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SafeUserText } from "@/components/ui/safe-text";
import { cn } from "@/lib/utils";

export interface ErrorFallbackCardProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  showHomeLink?: boolean;
  className?: string;
}

/**
 * Kullanıcıya teknik yığın izi (stack trace) sızdırmadan anlaşılır Türkçe
 * açıklama ve tek tıkla "Tekrar Dene" aksiyonu sunan hata kartı.
 */
export function ErrorFallbackCard({
  title = "Beklenmeyen bir sorun oluştu",
  description = "İçeriği yüklerken geçici bir bağlantı veya işlem sorunu yaşandı. Tek tıkla yeniden deneyebilirsiniz.",
  onRetry,
  showHomeLink = false,
  className,
}: ErrorFallbackCardProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-2xl border border-status-danger-border bg-status-danger-bg/45 px-6 py-10 text-center",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-status-danger-bg text-status-danger-fg"
      >
        <AlertTriangle className="h-6 w-6" />
      </span>

      <SafeUserText
        as="p"
        text={title}
        allowNewlines={false}
        maxLength={140}
        className="text-base font-bold text-foreground"
      />

      <SafeUserText
        as="p"
        text={description}
        maxLength={320}
        className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm"
      />

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
        {onRetry ? (
          <Button type="button" onClick={onRetry} variant="default">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Tekrar Dene</span>
          </Button>
        ) : null}

        {showHomeLink ? (
          <Button asChild variant="outline">
            <Link href="/">
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Ana Sayfaya Dön</span>
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallbackTitle?: string;
  fallbackDescription?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  override render() {
    if (this.state.hasError) {
      return (
        <ErrorFallbackCard
          title={this.props.fallbackTitle}
          description={this.props.fallbackDescription}
          onRetry={this.handleReset}
        />
      );
    }

    return this.props.children;
  }
}
