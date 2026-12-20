import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { ResendVerificationForm } from "@/components/auth/resend-verification-form";
import { SiteHeader } from "@/components/layout/site-header";
import { NOINDEX_ROBOTS } from "@/lib/seo/site-metadata";

export const metadata: Metadata = {
  robots: NOINDEX_ROBOTS,
  title: "E-posta Doğrulama",
  description:
    "Güvenli komşu profilinizi aktifleştirmek için e-posta adresinizi doğrulayın.",
};

interface EmailVerificationPageProps {
  searchParams: Promise<{
    email?: string;
    dev_token?: string;
  }>;
}

export default async function EmailVerificationPage({
  searchParams,
}: EmailVerificationPageProps) {
  const params = await searchParams;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="mb-6 space-y-3 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-muted text-primary">
              <Mail className="h-7 w-7" aria-hidden="true" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              E-posta Gelen Kutunu Kontrol Et
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {params.email ? (
                <>
                  <strong className="text-foreground">{params.email}</strong>{" "}
                  adresine bir doğrulama bağlantısı gönderdik. Bağlantıya
                  tıkladığında otomatik olarak 2 adımlı mahalle kurulumuna
                  yönlendirileceksin.
                </>
              ) : (
                "Kayıt olduğun e-posta adresine gönderilen doğrulama bağlantısına tıklayarak komşu hesabını aktifleştirebilirsin."
              )}
            </p>
          </div>

          <ResendVerificationForm
            initialEmail={params.email ?? ""}
            devVerificationToken={params.dev_token}
          />

          <div className="mt-6 border-t border-border pt-4 text-center">
            <Link
              href="/giris"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Giriş sayfasına dön</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
