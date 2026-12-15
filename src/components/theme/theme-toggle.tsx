"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";

const MODE_LABELS = {
  system: "Sistem Teması (değiştirmek için tıklayın)",
  light: "Aydınlık Tema aktif (Karanlık temaya geçmek için tıklayın)",
  dark: "Karanlık Tema aktif (Sistem temasına geçmek için tıklayın)",
} as const;

export function ThemeToggle() {
  const { mode, cycleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={cycleTheme}
      aria-label={MODE_LABELS[mode]}
      title={MODE_LABELS[mode]}
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-2.5 py-2 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {mode === "light" ? (
        <Sun className="h-4 w-4 text-accent" aria-hidden="true" />
      ) : mode === "dark" ? (
        <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
      ) : (
        <Monitor className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      )}
      <span className="hidden lg:inline">
        {mode === "light" ? "Aydınlık" : mode === "dark" ? "Karanlık" : "Oto"}
      </span>
    </button>
  );
}
