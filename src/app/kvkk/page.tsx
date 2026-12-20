import type { Metadata } from "next";
import Link from "next/link";
import { FileCheck2, Lock, MapPinOff, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { CURRENT_KVKK_POLICY_VERSION } from "@/lib/validations/auth";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "KVKK Aydınlatma Metni ve Gizlilik İlkeleri",
  description:
    "6698 Sayılı Kişisel Verilerin Korunması Kanunu kapsamında KOMŞU veri minimizasyonu, ~500m konum bulanıklaştırma ve kullanıcı hakları.",
  path: "/kvkk",
});

export default function KvkkPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        <header className="space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Sürüm {CURRENT_KVKK_POLICY_VERSION} • 6698 Sayılı KVKK Uyumlu
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            KVKK Aydınlatma Metni ve Konum Gizliliği Taahhüdü
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground">
            KOMŞU Mahalle Dayanışma Platformu olarak kişisel verilerinizi{" "}
            <strong>veri minimizasyonu</strong> ve{" "}
            <strong>tasarımdan itibaren gizlilik (Privacy by Design)</strong>{" "}
            ilkeleriyle koruyoruz.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: MapPinOff,
              title: "Tam Adres Saklanmaz",
              desc: "Sokak, bina ve daire numarası talep edilmez; koordinatlar ~500m mahalle ızgarasına yuvarlanır.",
            },
            {
              icon: Lock,
              title: "PII İzolasyonu & RLS",
              desc: "E-posta ve tam adınız PostgreSQL Row-Level Security ile korunur, diğer komşulara gösterilmez.",
            },
            {
              icon: FileCheck2,
              title: "Tek Tıkla Veri Hakları",
              desc: "Tüm verilerinizi JSON formatında indirebilir veya hesabınızı kalıcı olarak silebilirsiniz.",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-border bg-surface p-5 shadow-2xs"
              >
                <Icon
                  className="mb-3 h-5 w-5 text-primary"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-bold text-foreground">
                  {card.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {card.desc}
                </p>
              </div>
            );
          })}
        </div>

        <article className="space-y-6 rounded-2xl border border-border bg-surface p-6 text-sm leading-relaxed text-foreground shadow-xs sm:p-8">
          <section className="space-y-2">
            <h2 className="text-lg font-bold">
              1. Veri Sorumlusu ve İşleme Amacı
            </h2>
            <p className="text-muted-foreground">
              6698 sayılı Kişisel Verilerin Korunması Kanunu
              (&ldquo;KVKK&rdquo;) uyarınca kişisel verileriniz; komşuluk
              dayanışması kapsamında kullanılabilir eşyaların ödünç verilmesi,
              hesap güvenliğinin sağlanması, komşu güven puanının hesaplanması
              ve kötüye kullanımın önlenmesi amaçlarıyla sınırlı olarak
              işlenmektedir.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">
              2. İşlenen Kişisel Veri Kategorileri ve Konum Bulanıklaştırma
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              <li>
                <strong className="text-foreground">Kimlik ve İletişim:</strong>{" "}
                E-posta adresi, ad soyad (yalnızca hesap sahibine görünür) ve
                komşulara gösterilen kısaltılmış görünen ad (ör. Ayşe Y.).
              </li>
              <li>
                <strong className="text-foreground">
                  Yaklaşık Mahalle Konumu (~500m):
                </strong>{" "}
                Kesin GPS koordinatlarınız veritabanına yazılmadan önce en az
                300m / varsayılan 500m mahalle ızgara merkezine yuvarlanır ve
                istemci yanıtlarında koordinat bilgisi sızdırılmaz.
              </li>
              <li>
                <strong className="text-foreground">
                  Paylaşım ve Güven Verileri:
                </strong>{" "}
                Eklenen eşya ilanları, ödünç talep tarihleri, tamamlanan
                teslimler ve komşu değerlendirmeleri.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">
              3. Hukuki Sebep ve Açık Rıza Yönetimi
            </h2>
            <p className="text-muted-foreground">
              Üyelik sözleşmesinin kurulması ve ifası (KVKK m. 5/2-c), veri
              sorumlusunun meşru menfaati (m. 5/2-f) ve yaklaşık mahalle
              eşleştirmesi için verdiğiniz <strong>açık rıza</strong> (m. 5/1)
              hukuki sebeplerine dayanılmaktadır. Açık rızanızı dilediğiniz an
              hesap ayarlarınızdan geri çekebilir ve verilerinizi
              silebilirsiniz.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-bold">
              4. KVKK Madde 11 Kapsamındaki Haklarınız
            </h2>
            <p className="text-muted-foreground">
              Hesabınıza giriş yaptıktan sonra{" "}
              <Link
                href="/profil/kvkk"
                className="font-semibold text-primary underline underline-offset-2"
              >
                KVKK &amp; Veri Hakları Merkezi
              </Link>{" "}
              sayfasından tüm kişisel verilerinizi makinece okunabilir{" "}
              <code>JSON</code> formatında anında dışa aktarabilir veya
              hesabınızı tüm ilişkili kayıtlarla birlikte kalıcı olarak
              silebilirsiniz.
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}
