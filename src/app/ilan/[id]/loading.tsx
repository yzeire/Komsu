import { SiteHeader } from "@/components/layout/site-header";
import { DetailViewSkeleton } from "@/components/ui/skeleton";

export default function ItemDetailLoading() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <DetailViewSkeleton />
      </main>
    </div>
  );
}
