import { SiteHeader } from "@/components/layout/site-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function DiscoveryLoading() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main
        aria-busy="true"
        aria-label="Yakın çevre keşif sayfası yükleniyor"
        className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6"
      >
        <div className="space-y-2">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-9 w-80" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>

        <Skeleton className="h-44 w-full rounded-2xl" />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-border bg-surface"
            >
              <Skeleton className="aspect-[4/3] w-full rounded-none" />
              <div className="space-y-2.5 p-4">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
