"use client";

import { useState } from "react";
import {
  AppWindow,
  BellRing,
  Bug,
  CheckCircle2,
  Monitor,
  Moon,
  PanelRightOpen,
  Sun,
} from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ErrorBoundary } from "@/components/ui/error-boundary";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

function SimulatedFaultyWidget({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("Simüle edilmiş bileşen hatası");
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-status-success-border bg-status-success-bg/50 p-4 text-xs text-status-success-fg">
      <div className="flex items-center gap-2 font-medium">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Bileşen sağlıklı çalışıyor.</span>
      </div>
    </div>
  );
}

export function InteractivePrimitivesDemo() {
  const { toast } = useToast();
  const { mode, setMode } = useTheme();
  const [shouldThrow, setShouldThrow] = useState(false);

  return (
    <div className="space-y-6">
      {/* Tema Seçici (Aydınlık / Karanlık / Sistem) */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={mode === "light" ? "default" : "outline"}
          size="sm"
          onClick={() => setMode("light")}
        >
          <Sun className="h-4 w-4" aria-hidden="true" />
          <span>Aydınlık Tema</span>
        </Button>

        <Button
          type="button"
          variant={mode === "dark" ? "default" : "outline"}
          size="sm"
          onClick={() => setMode("dark")}
        >
          <Moon className="h-4 w-4" aria-hidden="true" />
          <span>Karanlık Tema</span>
        </Button>

        <Button
          type="button"
          variant={mode === "system" ? "default" : "outline"}
          size="sm"
          onClick={() => setMode("system")}
        >
          <Monitor className="h-4 w-4" aria-hidden="true" />
          <span>Sistem Tercihi</span>
        </Button>
      </div>

      {/* Dialog, Sheet ve Toast Etkileşimleri */}
      <div className="flex flex-wrap items-center gap-3">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="default">
              <AppWindow className="h-4 w-4" aria-hidden="true" />
              <span>Ödünç Onay Modalı (Dialog)</span>
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Ödünç Talebi Gönder</DialogTitle>
              <DialogDescription>
                Komşunuza kısa bir kullanım notu bırakabilirsiniz. Esc tuşu veya
                kapatma düğmesiyle klavyeden çıkmak mümkündür.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <label
                htmlFor="demo-dialog-note"
                className="block text-xs font-semibold text-foreground"
              >
                Komşuya Notunuz
              </label>
              <Input
                id="demo-dialog-note"
                placeholder="Cumartesi sabah raf montajı için uygun mudur?"
              />
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Vazgeç</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button
                  variant="default"
                  onClick={() =>
                    toast({
                      title: "Ödünç talebi iletildi",
                      description:
                        "Komşunuz yanıt verdiğinde anında bilgilendirileceksiniz.",
                      tone: "success",
                    })
                  }
                >
                  Talebi Gönder
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Sheet>
          <SheetTrigger asChild>
            <Button variant="secondary">
              <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
              <span>Mahalle Filtre Çekmecesi (Sheet)</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="right">
            <SheetHeader>
              <SheetTitle>Mahalle Filtreleri</SheetTitle>
              <SheetDescription>
                Yaklaşık ~500m çevredeki müsait eşyaları kategoriye göre süzün.
              </SheetDescription>
            </SheetHeader>
            <div className="space-y-3 py-2 text-sm">
              <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5">
                <p className="font-semibold text-foreground">
                  Konum Gizliliği Aktif
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Aramalar hiçbir zaman kesin ev adresi kullanmaz.
                </p>
              </div>
            </div>
            <SheetFooter>
              <SheetClose asChild>
                <Button variant="default" className="w-full">
                  Filtreleri Uygula
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>

        <Button
          type="button"
          variant="outline"
          onClick={() =>
            toast({
              title: "Komşuluk bildirimi",
              description:
                "Ayşe Y. darbeli matkap ödünç talebinizi onayladı! (Esc ile kapatılabilir)",
              tone: "info",
            })
          }
        >
          <BellRing className="h-4 w-4" aria-hidden="true" />
          <span>Toast Bildirimi Göster</span>
        </Button>
      </div>

      {/* Canlı Kurtarılabilir Error Boundary Testi */}
      <div className="space-y-3 rounded-2xl border border-border bg-surface-muted/35 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Error Boundary Kurtarma Testi
            </p>
            <p className="text-xs text-muted-foreground">
              Alt bileşen hata fırlattığında tüm sayfa çökmez; tek tıkla
              &ldquo;Tekrar Dene&rdquo; ile kurtarılır.
            </p>
          </div>

          {!shouldThrow ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setShouldThrow(true)}
            >
              <Bug className="h-4 w-4" aria-hidden="true" />
              <span>Hata Durumunu Simüle Et</span>
            </Button>
          ) : null}
        </div>

        <ErrorBoundary
          fallbackTitle="Bileşen geçici olarak durakladı"
          fallbackDescription="Simüle edilen hata ErrorBoundary tarafından yakalandı. Tekrar Dene düğmesiyle bileşeni sıfırlayabilirsiniz."
          onReset={() => setShouldThrow(false)}
        >
          <SimulatedFaultyWidget shouldThrow={shouldThrow} />
        </ErrorBoundary>
      </div>
    </div>
  );
}
