"use client";

import { useEffect } from "react";
import { ErrorFallbackCard } from "@/components/ui/error-boundary";
import { captureException } from "@/lib/monitoring/sentry";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    void captureException(error, {
      runtime: "browser",
      tags: {
        boundary: "route-error",
        ...(error.digest ? { digest: error.digest } : {}),
      },
    });
  }, [error]);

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
