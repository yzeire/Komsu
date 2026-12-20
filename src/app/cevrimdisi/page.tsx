import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff, RefreshCw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  title: "Çevrimdışı",
  description:
    "İnternet bağlantınız şu anda kesik görünüyor. Bağlantı geri geldiğinde KOMŞU'ya kaldığınız yerden devam edebilirsiniz.",
  robots: NOINDEX_ROBOTS,
};

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col items-center justify-center px-4 py-12 text-center">
      <Card className="w-full space-y-5 p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-primary">
          <WifiOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Şu Anda Çevrimdışısınız
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            İnternet bağlantınız kesildi. Kişisel verilerinizi ve mahalle
            gizliliğinizi korumak için özel sayfalar çevrimdışı önbellekte
            tutulmaz. Bağlantınız geri geldiğinde yeniden deneyebilirsiniz.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button asChild>
            <Link href="/kesfet">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Tekrar Dene</span>
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Ana Sayfa</span>
            </Link>
          </Button>
        </div>
      </Card>
    </main>
  );
}
