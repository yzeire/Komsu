import { HandHeart, MapPin, ShieldCheck, Sparkles } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  BORROW_REQUEST_STATUS_BADGES,
  ITEM_SHARING_TYPE_BADGES,
  ITEM_STATUS_BADGES,
  NEED_URGENCY_BADGES,
  VERIFICATION_LEVEL_BADGES,
} from "@/lib/constants/status-badges";

const pillars = [
  {
    icon: Sparkles,
    title: "Yapay Zekâ ile Hızlı Paylaşım",
    description:
      "Fotoğrafı yükle; yapay zekâ eşyayı tanısın, başlık ve kategoriyi saniyeler içinde önersin.",
  },
  {
    icon: MapPin,
    title: "Gizlilik Korumalı Mahalle Keşfi",
    description:
      "Tam ev adresin gizli kalır; yalnızca yaklaşık mahalle yarıçapında yakın komşularla eşleşirsin.",
  },
  {
    icon: ShieldCheck,
    title: "Güvenli Teslim ve Dayanışma",
    description:
      "Doğrulanmış komşu profilleri, takvim kontrolü ve teslim koduyla güvenle ödünç al ve iade et.",
  },
] as const;

const sampleBadges = [
  ITEM_STATUS_BADGES.AVAILABLE,
  ITEM_SHARING_TYPE_BADGES.BORROW,
  VERIFICATION_LEVEL_BADGES.NEIGHBORHOOD_VERIFIED,
  BORROW_REQUEST_STATUS_BADGES.PENDING,
  BORROW_REQUEST_STATUS_BADGES.RETURNED,
  NEED_URGENCY_BADGES.HIGH,
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface/80 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm"
            >
              <HandHeart className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight">KOMŞU</span>
          </div>
          <span className="rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            Faz 2 • Veritabanı &amp; Güvenlik Hazır
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-6">
        <section aria-labelledby="hero-heading" className="max-w-3xl space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm font-medium text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Yapay Zekâ Destekli Komşuluk Dayanışması
          </p>
          <h1
            id="hero-heading"
            className="text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Nadiren kullandığın eşyalar dolapta beklemesin, komşunun işini
            görsün.
          </h1>
          <p className="text-lg leading-relaxed text-muted-foreground">
            KOMŞU, evinde veya yurdunda yılda birkaç kez kullandığın eşyaları
            yakın çevrendeki ihtiyaç sahipleriyle güvenle buluşturur; gereksiz
            tüketimi azaltır ve mahalle kültürünü dijitale taşır.
          </p>

          <div
            aria-label="Mahalle paylaşım durum rozetleri"
            className="flex flex-wrap items-center gap-2 pt-2"
          >
            {sampleBadges.map((badge) => (
              <StatusBadge key={badge.label} meta={badge} />
            ))}
          </div>
        </section>

        <section
          aria-label="Temel özellikler"
          className="mt-14 grid gap-6 sm:grid-cols-3"
        >
          {pillars.map(({ icon: Icon, title, description }) => (
            <article
              key={title}
              className="rounded-2xl border border-border bg-surface p-6 shadow-xs transition-colors duration-200 hover:border-primary/50"
            >
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-surface-muted text-primary">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
            </article>
          ))}
        </section>
      </main>

      <footer className="border-t border-border py-6 text-center text-xs text-muted-foreground">
        KOMŞU Platformu — Güvenlik, Performans ve Mahalle Dayanışması Odaklı
      </footer>
    </div>
  );
}
