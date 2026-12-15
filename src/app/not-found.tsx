import { Compass } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
        <EmptyState
          icon={Compass}
          title="Aradığınız mahalle sayfası bulunamadı"
          description="Bağlantı değişmiş veya ilan kaldırılmış olabilir. Ana sayfadan yakın çevrenizdeki paylaşımlara göz atabilirsiniz."
          actionLabel="Ana Sayfaya Dön"
          actionHref="/"
        />
      </main>
    </div>
  );
}
