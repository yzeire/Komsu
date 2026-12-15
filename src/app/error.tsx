"use client";

import { ErrorFallbackCard } from "@/components/ui/error-boundary";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
      <ErrorFallbackCard
        title="Sayfa yüklenirken bir aksaklık yaşandı"
        description="Mahalle verilerine şu anda geçici olarak ulaşılamadı. Tek tıkla sayfayı yeniden yükleyebilir veya ana sayfaya dönebilirsiniz."
        onRetry={reset}
        showHomeLink
      />
    </main>
  );
}
