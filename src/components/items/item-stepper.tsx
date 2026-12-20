import { Camera, Handshake, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

export type ItemWizardStepNumber = 1 | 2 | 3;

export interface ItemStepperProps {
  currentStep: ItemWizardStepNumber;
  onSelectStep?: (step: ItemWizardStepNumber) => void;
  disabled?: boolean;
}

const STEPS: ReadonlyArray<{
  num: ItemWizardStepNumber;
  title: string;
  subtitle: string;
  icon: typeof Camera;
}> = [
  {
    num: 1,
    title: "1. Fotoğraf & AI Önerisi",
    subtitle: "WebP fotoğraf ve otomatik tanıma",
    icon: Camera,
  },
  {
    num: 2,
    title: "2. Paylaşım Koşulları",
    subtitle: "Ödünç süresi ve teslim notu",
    icon: Handshake,
  },
  {
    num: 3,
    title: "3. Yaklaşık Konum & Yayınla",
    subtitle: "~500m mahalle gizliliği ve onay",
    icon: MapPin,
  },
];

export function ItemStepper({
  currentStep,
  onSelectStep,
  disabled = false,
}: ItemStepperProps) {
  return (
    <ol
      aria-label="Eşya ekleme adımları"
      className="grid gap-2.5 sm:grid-cols-3"
    >
      {STEPS.map((item) => {
        const Icon = item.icon;
        const isActive = currentStep === item.num;
        const isCompleted = currentStep > item.num;

        return (
          <li key={item.num} className="flex">
            <button
              type="button"
              disabled={disabled || !onSelectStep}
              onClick={() => onSelectStep?.(item.num)}
              aria-current={isActive ? "step" : undefined}
              className={cn(
                "flex min-h-14 w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-default",
                isActive
                  ? "border-primary bg-surface shadow-xs"
                  : isCompleted
                    ? "border-status-success-border bg-status-success-bg/70 hover:bg-status-success-bg"
                    : "border-border bg-surface-muted/60 hover:bg-surface-muted",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors duration-150",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : isCompleted
                      ? "bg-status-success-bg text-status-success-fg"
                      : "bg-surface text-muted-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {item.title}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {item.subtitle}
                </p>
              </div>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
