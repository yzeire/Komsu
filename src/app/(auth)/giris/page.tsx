import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { GoogleOAuthButton } from "@/components/auth/google-oauth-button";
import { LoginForm } from "@/components/auth/login-form";
import { SiteHeader } from "@/components/layout/site-header";
import { sanitizeNextRedirectPath } from "@/lib/validations/auth";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Giriş Yap",
  description:
    "KOMŞU hesabınıza güvenle giriş yapın ve yakın çevrenizdeki eşya paylaşımlarına katılın.",
  path: "/giris",
});

interface LoginPageProps {
  searchParams: Promise<{
    next?: string;
    error?: string;
    cikis?: string;
    hesapSilindi?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeNext = sanitizeNextRedirectPath(params.next, "/profil");

  const initialBanner = params.error
    ? { tone: "danger" as const, text: params.error }
    : params.hesapSilindi === "1"
      ? {
          tone: "info" as const,
          text: "Hesabınız ve ilişkili kişisel verileriniz KVKK talebiniz doğrultusunda kalıcı olarak silinmiştir.",
        }
      : params.cikis === "1"
        ? {
            tone: "success" as const,
            text: "Oturumunuz güvenli şekilde kapatıldı.",
          }
        : null;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="mb-6 space-y-2 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-primary">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Güvenli Komşu Oturumu
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Mahallene Tekrar Hoş Geldin
            </h1>
            <p className="text-sm text-muted-foreground">
              E-posta adresin veya Google hesabınla hızlıca giriş yap.
            </p>
          </div>

          <div className="space-y-5">
            <GoogleOAuthButton
              label="Google ile Giriş Yap"
              nextPath={safeNext}
            />

            <div className="relative flex items-center py-1">
              <div className="grow border-t border-border" />
              <span className="mx-3 shrink text-xs font-medium text-muted-foreground">
                veya e-posta ile
              </span>
              <div className="grow border-t border-border" />
            </div>

            <LoginForm nextPath={safeNext} initialBanner={initialBanner} />
          </div>
        </div>
      </main>
    </div>
  );
}
