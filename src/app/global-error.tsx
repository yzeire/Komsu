"use client";

import Link from "next/link";
import { useEffect } from "react";
import { captureException } from "@/lib/monitoring/sentry";

export default function GlobalError({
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
        boundary: "global-error",
        ...(error.digest ? { digest: error.digest } : {}),
      },
    });
  }, [error]);

  return (
    <html lang="tr">
      <body className="flex min-h-screen items-center justify-center bg-[#faf7f2] px-4 text-[#1f2937] antialiased">
        <main className="w-full max-w-lg rounded-2xl border border-[#e5dfd5] bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold">Beklenmeyen bir hata oluştu</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#4b5563]">
            KOMŞU ekibi bu durumdan otomatik olarak haberdar edildi. Sayfayı
            yeniden yükleyerek devam edebilirsiniz.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#c25e32] px-5 py-2.5 text-sm font-semibold text-white hover:opacity-95"
            >
              Tekrar Dene
            </button>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#e5dfd5] bg-[#faf7f2] px-5 py-2.5 text-sm font-semibold text-[#1f2937]"
            >
              Ana Sayfaya Dön
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
