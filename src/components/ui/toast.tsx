"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import { SafeUserText } from "@/components/ui/safe-text";
import { cn } from "@/lib/utils";

export type ToastTone = "default" | "success" | "warning" | "danger" | "info";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}

interface ToastContextValue {
  toasts: ToastItem[];
  toast: (item: Omit<ToastItem, "id">) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<
  ToastTone,
  { container: string; Icon: typeof CheckCircle2 }
> = {
  default: {
    container: "border-border bg-surface text-foreground",
    Icon: Info,
  },
  success: {
    container:
      "border-status-success-border bg-status-success-bg text-status-success-fg",
    Icon: CheckCircle2,
  },
  warning: {
    container:
      "border-status-warning-border bg-status-warning-bg text-status-warning-fg",
    Icon: AlertTriangle,
  },
  danger: {
    container:
      "border-status-danger-border bg-status-danger-bg text-status-danger-fg",
    Icon: AlertCircle,
  },
  info: {
    container:
      "border-status-info-border bg-status-info-bg text-status-info-fg",
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (item: Omit<ToastItem, "id">) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = item.durationMs ?? 4500;
      setToasts((prev) => [...prev.slice(-3), { ...item, id, durationMs }]);

      if (durationMs > 0 && typeof window !== "undefined") {
        window.setTimeout(() => {
          dismissToast(id);
        }, durationMs);
      }

      return id;
    },
    [dismissToast],
  );

  // Klavye erişilebilirliği: Esc tuşu en son bildirimi kapatır
  useEffect(() => {
    if (toasts.length === 0) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        const latest = toasts[toasts.length - 1];
        if (latest) {
          dismissToast(latest.id);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toasts, dismissToast]);

  const value = useMemo(
    () => ({ toasts, toast, dismissToast }),
    [toasts, toast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <Toaster toasts={toasts} onDismiss={dismissToast} />
    </ToastContext.Provider>
  );
}

export function Toaster({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-label="Bildirimler"
      className="pointer-events-none fixed right-4 bottom-20 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 md:bottom-5"
    >
      {toasts.map((item) => {
        const tone = item.tone ?? "default";
        const { container, Icon } = TONE_STYLES[tone];
        const isUrgent = tone === "danger";

        return (
          <div
            key={item.id}
            role={isUrgent ? "alert" : "status"}
            aria-live={isUrgent ? "assertive" : "polite"}
            className={cn(
              "pointer-events-auto flex items-start justify-between gap-3 rounded-2xl border p-4 shadow-md transition-all duration-200",
              container,
            )}
          >
            <div className="flex items-start gap-2.5">
              <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <SafeUserText
                  as="p"
                  text={item.title}
                  allowNewlines={false}
                  maxLength={140}
                  className="text-sm font-semibold"
                />
                {item.description ? (
                  <SafeUserText
                    as="p"
                    text={item.description}
                    allowNewlines={false}
                    maxLength={260}
                    className="text-xs opacity-90"
                  />
                ) : null}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="Bildirimi kapat"
              className="inline-flex min-h-11 min-w-11 -m-1.5 shrink-0 items-center justify-center rounded-xl transition-opacity duration-150 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toasts: [] as ToastItem[],
      toast: () => "",
      dismissToast: () => {},
    };
  }
  return ctx;
}
