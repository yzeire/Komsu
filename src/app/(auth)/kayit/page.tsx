import type { Metadata } from "next";
import { MapPin, ShieldCheck } from "lucide-react";
import { GoogleOAuthButton } from "@/components/auth/google-oauth-button";
import { SignUpForm } from "@/components/auth/signup-form";
import { SiteHeader } from "@/components/layout/site-header";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Mahallene Katıl",
  description:
    "KOMŞU'ya güvenle kayıt olun, tam adresinizi paylaşmadan ~500m mahalle dayanışmasına katılın.",
  path: "/kayit",
});

export default function SignUpPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xs sm:p-8">
          <div className="mb-6 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-primary">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                ~500m Konum Gizliliği
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                KVKK Uyumlu
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Mahalle Dayanışmasına Katıl
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Nadiren kullanılan eşyaları yakın komşularınla güvenle paylaşmak
              için birkaç saniyede hesabını oluştur.
            </p>
          </div>

          <div className="space-y-5">
            <GoogleOAuthButton
              label="Google ile Hızlı Kayıt Ol"
              nextPath="/onboarding"
            />

            <div className="relative flex items-center py-1">
              <div className="grow border-t border-border" />
              <span className="mx-3 shrink text-xs font-medium text-muted-foreground">
                veya e-posta ve şifre ile
              </span>
              <div className="grow border-t border-border" />
            </div>

            <SignUpForm />
          </div>
        </div>
      </main>
    </div>
  );
}
