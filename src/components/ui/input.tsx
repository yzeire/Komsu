import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * KOMŞU Özelleştirilmiş Input ve Textarea Bileşenleri (shadcn/ui)
 * - Minimum 44px yükseklik (min-h-11)
 * - WCAG 2.1 AA aria-invalid hata vurgusu ve tutarlı odak halkası
 */
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        "flex min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground shadow-2xs transition-colors duration-150 placeholder:text-muted-foreground/75 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-status-danger-fg",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "flex min-h-24 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground shadow-2xs transition-colors duration-150 placeholder:text-muted-foreground/75 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:border-status-danger-fg",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
