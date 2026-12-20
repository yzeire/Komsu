import type { Metadata } from "next";
import { Layers, PackageSearch, ShieldCheck } from "lucide-react";
import { InteractivePrimitivesDemo } from "@/components/design-system/interactive-primitives-demo";
import { SiteHeader } from "@/components/layout/site-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Textarea } from "@/components/ui/input";
import { SafeUserText } from "@/components/ui/safe-text";
import { ItemCardSkeleton } from "@/components/ui/skeleton";
import {
  auditPaletteWcagContrast,
  KOMSU_DARK_PALETTE,
  KOMSU_LIGHT_PALETTE,
  KOMSU_TYPOGRAPHY_SCALE,
} from "@/lib/design-system/tokens";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "Tasarım Sistemi ve Çekirdek UI Bileşenleri",
  description:
    "KOMŞU sıcak mahalle tasarım token'ları, WCAG 2.1 AA kontrast doğrulaması ve özelleştirilmiş shadcn/ui bileşenleri.",
};

const COLOR_SWATCHES = [
  {
    name: "Primary (Orman Yeşili)",
    boxClass: "bg-primary text-primary-foreground",
    token: "--primary",
  },
  {
    name: "Secondary (Sıcak Toprak / Kil)",
    boxClass: "bg-secondary text-secondary-foreground",
    token: "--secondary",
  },
  {
    name: "Accent (Kehribar / Kiremit)",
    boxClass: "bg-accent text-accent-foreground",
    token: "--accent",
  },
  {
    name: "Surface & Foreground",
    boxClass: "border border-border bg-surface text-foreground",
    token: "--surface",
  },
  {
    name: "Surface Muted (Keten Kum)",
    boxClass: "border border-border bg-surface-muted text-muted-foreground",
    token: "--surface-muted",
  },
  {
    name: "Status Success (Müsait / Güven)",
    boxClass:
      "border border-status-success-border bg-status-success-bg text-status-success-fg",
    token: "--status-success-*",
  },
] as const;

export default function DesignSystemShowcasePage() {
  const lightAudit = auditPaletteWcagContrast(KOMSU_LIGHT_PALETTE);
  const darkAudit = auditPaletteWcagContrast(KOMSU_DARK_PALETTE);
  const minLightRatio = Math.min(...lightAudit.map((p) => p.ratio));
  const minDarkRatio = Math.min(...darkAudit.map((p) => p.ratio));

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                WCAG 2.1 AA Doğrulandı (Min {minLightRatio}:1 Light /{" "}
                {minDarkRatio}:1 Dark)
              </span>
            </Badge>
            <Badge variant="info">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Faz 4 • shadcn/ui &amp; Token Mimarisi</span>
            </Badge>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            KOMŞU Tasarım Sistemi ve Çekirdek Bileşenler
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Sıcak mahalle dayanışmasını yansıtan toprak ve yeşil renk
            token&apos;ları, minimum <code>44x44px</code> dokunma alanları,{" "}
            <code>150ms–250ms</code> mikro-etkileşimler ve güvenli metin kaçışı
            ile inşa edilen çekirdek arayüz katmanı.
          </p>
        </header>

        {/* 1. Marka Renk Token'ları */}
        <Card>
          <CardHeader>
            <CardTitle>
              1. Marka Renk Token&apos;ları (Light &amp; Dark)
            </CardTitle>
            <CardDescription>
              Rastgele hex değeri yerine tüm bileşenler yalnızca aşağıdaki CSS
              tema değişkenlerini kullanır.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COLOR_SWATCHES.map((swatch) => (
              <div
                key={swatch.token}
                className={`flex min-h-20 flex-col justify-between rounded-xl p-4 ${swatch.boxClass}`}
              >
                <span className="text-sm font-bold">{swatch.name}</span>
                <code className="font-mono text-xs opacity-90">
                  var({swatch.token})
                </code>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 2. Tipografi Ölçeği */}
        <Card>
          <CardHeader>
            <CardTitle>2. Tipografi Ölçeği (Geist Sans &amp; Mono)</CardTitle>
            <CardDescription>
              Mobil ve masaüstünde net görsel hiyerarşi sağlayan standart metin
              katmanları
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {KOMSU_TYPOGRAPHY_SCALE.map((item) => (
              <div
                key={item.name}
                className="flex flex-col justify-between gap-2 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
              >
                <div>
                  <p className={item.className}>{item.labelTr}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.usageTr}
                  </p>
                </div>
                <Badge variant="neutral" className="self-start sm:self-center">
                  {item.name}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 3. Button, Badge ve Input Varyantları */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>3. Button &amp; Badge Varyantları</CardTitle>
              <CardDescription>
                Tüm düğmeler en az 44x44px dokunma hedefi ve klavye odak
                halkasına sahiptir.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button variant="default">Birincil</Button>
                <Button variant="secondary">İkincil Toprak</Button>
                <Button variant="accent">Vurgu</Button>
                <Button variant="outline">Çerçeveli</Button>
                <Button variant="ghost">Hayalet</Button>
                <Button variant="destructive">Tehlike</Button>
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Badge variant="default">Varsayılan</Badge>
                <Badge variant="secondary">Toprak</Badge>
                <Badge variant="success">Müsait</Badge>
                <Badge variant="warning">Onay Bekliyor</Badge>
                <Badge variant="info">Ödünçte</Badge>
                <Badge variant="danger">Acil İhtiyaç</Badge>
                <Badge variant="neutral">Arşiv</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>4. Form Girişleri ve Güvenli Metin Kaçışı</CardTitle>
              <CardDescription>
                Erişilebilir Input/Textarea ve XSS/BiDi korumalı{" "}
                <code>SafeUserText</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="ds-sample-input"
                  className="block text-xs font-semibold text-foreground"
                >
                  Örnek Eşya Arama Alanı
                </label>
                <Input
                  id="ds-sample-input"
                  placeholder="Darbeli matkap, kamp çadırı, ütü..."
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="ds-sample-textarea"
                  className="block text-xs font-semibold text-foreground"
                >
                  Teslim Notu Alanı
                </label>
                <Textarea
                  id="ds-sample-textarea"
                  rows={2}
                  placeholder="Hafta içi akşam 18:00 sonrası apartman girişinde teslim edebilirim."
                />
              </div>
            </CardContent>
            <CardFooter className="text-xs text-muted-foreground">
              <span>Güvenli kaçış testi:</span>
              <SafeUserText
                text={
                  '<script>alert("xss")</script> — Düz metin olarak korunur'
                }
                allowNewlines={false}
                className="font-mono text-foreground"
              />
            </CardFooter>
          </Card>
        </div>

        {/* 5. Etkileşimli Dialog, Sheet, Toast, Tema ve Error Boundary */}
        <Card>
          <CardHeader>
            <CardTitle>
              5. Etkileşimli Bileşenler (Dialog, Sheet, Toast, Tema &amp; Error
              Boundary)
            </CardTitle>
            <CardDescription>
              Klavye (<code>Tab</code>, <code>Enter</code>, <code>Esc</code>) ve
              ekran okuyucu uyumlu canlı bileşen test alanı
            </CardDescription>
          </CardHeader>
          <CardContent>
            <InteractivePrimitivesDemo />
          </CardContent>
        </Card>

        {/* 6. Loading Skeleton ve Empty State */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>6. Loading Skeleton (CLS &lt; 0.1)</CardTitle>
              <CardDescription>
                Veri yüklenirken sayfa kaymasını önleyen eşya kartı iskeleti
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ItemCardSkeleton />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>7. Yönlendirici Empty State</CardTitle>
              <CardDescription>
                Sonuç bulunamadığında boş beyaz ekran yerine eylem odaklı geri
                bildirim
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EmptyState
                icon={PackageSearch}
                title="Bu kategoride henüz eşya paylaşılmadı"
                description="Yakın çevrende bu kategorideki ilk eşyayı paylaşarak komşularına öncülük edebilirsin."
                actionLabel="Ana Sayfayı Keşfet"
                actionHref="/"
              />
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
