# KOMŞU

# B. PROJE TANITIMI VE ÇÖZÜM YAKLAŞIMI

## 1. Proje Hakkında

KOMŞU, insanların yakın çevrelerinde bulunan kullanılabilir eşyaları birbirleriyle paylaşmasını sağlayan yapay zekâ destekli bir platformdur. Projenin temel amacı, kullanılmayan eşyaların ihtiyaç sahiplerine ulaştırılmasını sağlamak, gereksiz tüketimi azaltmak ve komşuluk dayanışmasını dijital ortama taşımaktır.

Günümüzde birçok insan evinde, yurdunda veya iş yerinde nadiren kullandığı eşyalara sahiptir. Aynı çevrede yaşayan başka insanlar ise bu eşyalara yalnızca kısa süreliğine ihtiyaç duyabilmektedir. Ancak insanların birbirlerinin hangi eşyalara sahip olduğunu bilmemesi, bu paylaşımın gerçekleşmesini zorlaştırmaktadır. KOMŞU, bu iki tarafı ortak bir platformda buluşturarak eşya paylaşımını kolaylaştırmayı hedeflemektedir.

## 2. Problem Tanımı

Projenin çözmeyi hedeflediği temel problem, kullanılabilir durumdaki eşyaların ihtiyaç duyabilecek kişilerden habersiz şekilde atıl kalmasıdır.

Bu problem sonucunda:
- Kullanılmayan eşyalar uzun süre değerlendirilmeden beklemektedir.
- Kısa süreli ihtiyaçlar için yeni ürün satın alınmaktadır.
- Gereksiz harcamalar ve tüketim artmaktadır.
- Yakın çevredeki paylaşım ve dayanışma fırsatları değerlendirilememektedir.
- Eşya ödünç alma ve iade süreçlerini düzenli şekilde takip etmek zorlaşmaktadır.

KOMŞU, bu sorunlara dijital ve yapay zekâ destekli bir paylaşım sistemiyle çözüm sunmayı amaçlamaktadır.

## 3. Çözüm Mimarisi

KOMŞU, kullanıcıların eşya ilanı oluşturabildiği, çevrelerindeki ilanları görüntüleyebildiği ve ihtiyaç duydukları eşyalar için ödünç alma talebi gönderebildiği bir platform olarak tasarlanmıştır.

Platformun çalışma mantığı şu şekildedir:

1. Kullanıcı sisteme kayıt olur ve paylaşmak istediği eşyanın fotoğrafını yükler.
2. Yapay zekâ, yüklenen fotoğrafı analiz ederek eşyanın türünü ve kategorisini tahmin eder.
3. Sistem, kullanıcıya eşya adı, kategori ve açıklama önerileri sunar.
4. Kullanıcı bilgileri kontrol ederek ilanını yayımlar.
5. Diğer kullanıcılar yakın çevrelerindeki eşya ilanlarını görüntüler veya ihtiyaçlarını arama alanına yazar.
6. Yapay zekâ destekli eşleştirme sistemi, ihtiyaç açıklaması ile mevcut ilanları karşılaştırarak uygun sonuçları önerir.
7. İhtiyaç sahibi kullanıcı, eşya sahibine ödünç alma talebi gönderir.
8. Eşya sahibi talebi kabul veya reddeder.
9. Kabul edilen taleplerin teslim ve iade tarihleri platform üzerinden takip edilir.

### Kullanılacak Teknolojiler ve Sabitlenmiş Sürümler

Ayrıntılı sürüm tablosu [ROADMAP.md](./ROADMAP.md) içinde yer almaktadır:
- **Next.js `15.5.x` (App Router) & React `19.0.x`:** SSR/ISR, Server Components, Instrumentation ve API/Server Actions altyapısı.
- **TypeScript `5.7.x` (`strict: true`):** Uçtan uca tip güvenli geliştirme.
- **Tailwind CSS `4.0.x` & shadcn/ui (Radix UI) + Lucide React `0.469.x`:** Erişilebilir (WCAG 2.1 AA) ve modern kullanıcı arayüzü.
- **Supabase (PostgreSQL `16` + PostGIS `3.4` + `pgvector`) & Prisma `6.2.x`:** Konum bazlı sorgular, vektör arama, kimlik doğrulama, RLS ve gerçek zamanlı mesajlaşma.
- **Google Gemini API (`@google/genai` `0.3.x`):** Fotoğraftan eşya tanıma, kategori önerme, semantik ihtiyaç eşleştirme ve içerik moderasyonu.
- **Zod `3.24.x` & Upstash Ratelimit `2.0.x`:** Sunucu taraflı doğrulama ve 5 kademeli API hız sınırlaması.
- **İzleme & Dağıtım:** Vercel (`fra1`), Sentry Envelope PII-maskeli hata izleme, Vercel Analytics & Speed Insights.
- **Test & Kalite:** Vitest `3.2.x` (v8 coverage), Playwright `1.66.x` E2E, ESLint `9.x`, Prettier `3.4.x`.

### Sistem Mimarisi

Kullanıcı arayüzü üzerinden alınan bilgiler uygulama sunucusuna iletilir. Sunucu, gerekli verileri veritabanında saklar ve yapay zekâ bileşenlerinden gelen sonuçları kullanıcıya sunar. Böylece ilan oluşturma, eşya arama ve ödünç alma süreçleri tek bir sistem üzerinden yönetilir.

## 4. Hedef Kitle

KOMŞU'nun hedef kitlesi, yakın çevresindeki insanlarla eşya paylaşmak veya ihtiyaç duyduğu eşyalara ödünç olarak ulaşmak isteyen bireylerdir.

Öncelikli hedef kullanıcı grupları:

- Üniversite öğrencileri ve KYK yurtlarında kalan öğrenciler.
- Aynı mahallede veya apartmanda yaşayan insanlar.
- Kullanmadığı eşyaları değerlendirmek isteyen bireyler.
- Kısa süreliğine bir eşyaya ihtiyaç duyan kişiler.
- Gereksiz alışveriş yapmak yerine paylaşımı tercih eden kullanıcılar.

Projenin ilk aşamada üniversite kampüsleri ve öğrenci yurtları gibi paylaşım ihtiyacının yoğun olabileceği alanlarda kullanılması hedeflenmektedir.

## 5. Beklenen Kazanımlar

KOMŞU projesinin hayata geçirilmesiyle aşağıdaki kazanımların elde edilmesi hedeflenmektedir:

**Kullanıcılar açısından:**
- İhtiyaç duyulan eşyalara yakın çevreden kolayca ulaşılması.
- Kullanılmayan eşyaların değerlendirilmesi.
- Gereksiz satın alma ihtiyacının azaltılması.
- Ödünç alma ve iade süreçlerinin düzenli takip edilmesi.

**Toplumsal açıdan:**
- Komşuluk ve dayanışma kültürünün güçlendirilmesi.
- İnsanlar arasında paylaşım alışkanlığının yaygınlaştırılması.
- Yerel topluluklar arasında iletişimin desteklenmesi.

**Çevresel açıdan:**
- Eşyaların kullanım ömrünün uzatılması.
- Gereksiz tüketimin azaltılmasına katkı sağlanması.
- Yeniden kullanım alışkanlığının teşvik edilmesi.

**Teknolojik açıdan:**
- Yapay zekâ ile fotoğraftan eşya tanıma teknolojisinin uygulanması.
- Akıllı eşleştirme sistemiyle kullanıcı deneyiminin geliştirilmesi.
- Yapay zekânın günlük hayattaki gerçek bir probleme çözüm olarak kullanılması.

## 6. Projenin Genel Değerlendirmesi

KOMŞU, yalnızca bir eşya paylaşım uygulaması değil, aynı zamanda toplumsal dayanışmayı ve kaynakların verimli kullanılmasını destekleyen bir teknoloji projesidir. Yapay zekâ destekli fotoğraf tanıma ve akıllı eşleştirme özellikleri sayesinde kullanıcıların eşya paylaşım sürecini kolaylaştırmayı hedeflemektedir.

Proje tamamlandığında kullanıcıların ihtiyaç duydukları eşyalara yakın çevrelerinden ulaşabildiği, kullanılmayan eşyaların yeniden değerlendirildiği ve paylaşım kültürünün dijital ortamda desteklendiği işlevsel bir platform ortaya çıkarılması amaçlanmaktadır.

---

# C. GELİŞTİRME ORTAMI VE KURULUM

## Hızlı Başlangıç

```bash
cp .env.example .env.local
npm install
npm run dev
```

## Veritabanı ve Migration Komutları (Supabase PostgreSQL 16 + PostGIS 3.4 + pgvector)
- `npm run db:generate` — Prisma `6.2.x` istemcisini üretir
- `npm run db:validate` — `prisma/schema.prisma` şema doğrulamasını çalıştırır
- `npm run db:migrate:deploy` — Supabase `DIRECT_URL` bağlantısı üzerinden migration'ları ve RLS politikalarını uygular
- `supabase/sql/verify_indexes_explain.sql` — PostGIS `GIST` ve `pgvector` `HNSW` indekslerini `EXPLAIN ANALYZE` ile doğrular

## Kimlik Doğrulama, Gizlilik Korumalı Profil ve KVKK Rotaları (Faz 3)
- `/giris` & `/kayit` — Supabase Auth e-posta/şifre + Google OAuth PKCE giriş/kayıt ve KVKK açık rıza onayları
- `/eposta-dogrulama` & `/api/auth/callback` — E-posta doğrulama ve güvenli `HttpOnly`/`Secure` oturum başlatma
- `/onboarding` — 2 adımlı komşu profili ve ~500m bulanıklaştırılmış mahalle kurulum sihirbazı (açık adres korumalı)
- `/profil`, `/profil/duzenle` & `/komsu/[id]` — Paylaşılan eşyalar, ödünç geçmişi ve komşu güven rozetleri ("Doğrulanmış Komşu", "Hızlı Yanıt", "Güvenilir Paylaşımcı")
- `/kvkk`, `/profil/kvkk` & `/api/account/export` — 6698 sayılı KVKK aydınlatma metni, JSON veri dışa aktarma ve kalıcı hesap silme

## Tasarım Sistemi ve Çekirdek UI/UX Katmanı (Faz 4)
- `/tasarim-sistemi` — KOMŞU marka renk token'ları (Light/Dark WCAG 2.1 AA >= 4.5:1), tipografi ölçeği ve etkileşimli bileşen vitrini
- `src/components/ui/` — Özelleştirilmiş `Button`, `Card`, `Input`, `Textarea`, `Badge`, `Dialog`, `Sheet`, `Toast`, `Skeleton`, `EmptyState`, `ErrorBoundary` ve `SafeUserText` bileşenleri
- `src/components/layout/` — Masaüstü üst menü, mobil `Sheet` çekmece ve tek elle erişilebilen mobil `BottomNavigationBar` (`>= 44x44px` dokunma hedefleri)

## Eşya Ekleme Akışı ve Yapay Zekâ Destekli Görsel Tanıma (Faz 5)
- `/ilan/ekle` — 3 adımlı eşya ekleme sihirbazı (`1. Fotoğraf & AI Önerisi` -> `2. Paylaşım Koşulları` -> `3. Yaklaşık Konum & Yayınla`), istemci tarafı WebP sıkıştırma ve `localStorage` taslak koruma
- `/api/items/upload-image` & Supabase Storage `item-images` — Sunucu tarafı MIME, boyut (`<= 5 MB`), binary magic-byte imza ve klasör sahipliği (`<owner_uuid>/...`) doğrulamalı güvenli görsel yükleme
- `/api/ai/analyze-item` & `src/lib/ai/gemini-item-service.ts` — Google Gemini Vision (`@google/genai` `0.3.x`, kullanıcı bazlı rate limit) ile fotoğraftan otomatik Türkçe başlık, kategori, açıklama, durum ve etiket önerisi + 768 boyutlu `pgvector` embedding üretimi
- `/ilan/[id]` & `/ilan/[id]/duzenle` — Koordinat/PII sızdırmayan herkese açık eşya detay sayfası ve IDOR korumalı ilan düzenleme, geçici olarak "Paylaşıma Kapalı" (`PAUSED`) yapma ve silme akışları

## Konum Bazlı Keşif, Harita Görünümü ve Hibrit Arama (Faz 6)
- `/kesfet` & `/api/discovery/items` — PostGIS `ST_DWithin` yarıçap filtrelemesi (`500m`, `1km`, `3km`, `5km`), anahtar kelime + kategori + `pgvector` doğal dil semantik hibrit araması, Zod doğrulaması ve `discovery` rate limiting
- Gizlilik Korumalı Harita (`Leaflet 1.9.4` + `react-leaflet 5`) — `next/dynamic` (`ssr: false`) ile lazy-load edilen, tam ev pini yerine ~500m bulanıklaştırılmış mahalle yarıçap çemberi gösteren etkileşimli harita
- Performans & UX — Server Components ilk yükleme, cursor-based pagination, `300ms` arama debounce ve sonuç bulunamadığında yarıçap genişletme / "İhtiyaç İlanı Aç" önerisi sunan `EmptyState`
- `/ilan/[id]` — Optimize `next/image` çoklu görsel galerisi, komşu güven kartı, müsaitlik durumu ve hızlı ödünç/paylaşım talebi butonu

## Ödünç Alma / Paylaşım Talebi ve Takvim Yönetimi (Faz 7)
- `src/lib/borrow/state-machine.ts` & `src/lib/borrow/borrow-service.ts` — `PENDING -> APPROVED / REJECTED -> HANDED_OVER -> RETURNED / CANCELLED` durum makinesi ve her geçişte talep eden / eşya sahibi IDOR yetki doğrulaması
- `src/lib/borrow/calendar-utils.ts` & `src/components/borrow/availability-calendar.tsx` — Tarih aralığı çakışma kontrolü, maksimum ödünç süresi denetimi ve WCAG 2.1 AA uyumlu görsel müsaitlik takvimi
- `src/lib/borrow/handover-code.ts` — Teslim alma ve iade etme anında karşılıklı onay için tek kullanımlık 6 haneli kod üretimi, tuzlu HMAC-SHA256 özetleme ve `timingSafeEqual` doğrulama
- `/talepler` & `src/app/actions/borrow-actions.ts` — Zod + rate limit korumalı Server Action'lar, React 19 `useOptimistic` anlık arayüz güncellemesi, hedefli `revalidatePath` ve 4 aşamalı görsel adım çubuğu (timeline)

## Gerçek Zamanlı Mesajlaşma ve Bildirimler (Faz 8)
- `/mesajlar` & `/mesajlar/[requestId]` — Supabase Realtime tabanlı paylaşım sohbet odaları, okundu işaretleme ve XSS/BiDi sanitizasyonu
- `src/components/notifications/notification-center-drawer.tsx` — Uygulama içi bildirim merkezi, e-posta bildirimleri (Resend) ve `/api/notifications/return-reminders` günlük iade hatırlatma cron'u

## Akıllı Eşleştirme, İhtiyaç İlanları ve Etki Sayacı (Faz 9)
- `/ihtiyaclar` & `/api/needs` — "İhtiyacım Var" topluluk panosu ve `pgvector` + coğrafi mesafe bazlı otomatik eşleştirme
- `/api/recommendations` & `src/components/home/` — Kişiselleştirilmiş mahalle önerileri ve tahmini CO₂ / bütçe tasarrufu etki sayacı

## Değerlendirme, Moderasyon ve Güvenlik Denetimi (Faz 10)
- `src/components/reviews/` & `src/lib/reviews/` — İade sonrası çift taraflı 1–5 yıldız değerlendirme ve veritabanı tetikleyicisiyle atomik güven puanı güncelleme
- `/moderasyon` & `src/lib/ai/gemini-moderation-service.ts` — Gemini AI içerik moderasyonu, şikayet/raporlama akışı ve [OWASP Top 10 Denetim Raporu](./SECURITY_AUDIT.md)

## Performans, SEO, PWA ve Uçtan Uca Testler (Faz 11)
- `@next/bundle-analyzer` (`npm run analyze`) — First Load JS shared `103 kB`, `optimizePackageImports` ve Core Web Vitals doğrulaması
- Dinamik `generateMetadata`, OpenGraph görselleri (`src/app/opengraph-image.tsx`), `sitemap.xml`, `robots.txt` ve PWA (`manifest.ts`, `public/sw.js`, `/cevrimdisi`)
- Vitest `3.2.x` (%94+ satır kapsaması) ve Playwright `1.66.x` uçtan uca kullanıcı yolculuğu testleri

## Canlıya Alma, İzleme ve Pilot Geri Bildirim (Faz 12 — `v1.0.0`)
- `vercel.json` & `/api/health` — Frankfurt (`fra1`) üretim yapılandırması, günlük Cron Job ve gizli anahtar sızdırmayan sağlık kontrolü uç noktası
- `src/instrumentation.ts` & `src/lib/monitoring/sentry.ts` — PII/KVKK maskeli Sentry Envelope sunucu & istemci hata izleme
- `src/components/monitoring/telemetry-provider.tsx` — Çerezsiz, gizlilik dostu Vercel Analytics ve Speed Insights
- `src/components/feedback/feedback-button.tsx` & `/api/feedback` — Her sayfadan erişilebilen pilot kullanıcı geri bildirim penceresi
- Operasyon & Katkı Belgeleri: [Canlıya Alma, Yedekleme & Rollback Rehberi](./docs/DEPLOYMENT_AND_OPS.md), [Pilot Test & v1.1 Backlog](./docs/PILOT_TESTING_AND_V1_1_BACKLOG.md), [Katkı Rehberi](./CONTRIBUTING.md), [Değişiklik Günlüğü](./CHANGELOG.md)

## Kalite Kapısı Komutları
- `npm test` / `npm run test:coverage` — Vitest (`3.2.x`) birim, güvenlik, PostgreSQL 16 RLS ve kapsama testleri
- `npm run test:e2e` — Playwright (`1.66.x`) uçtan uca tarayıcı testleri
- `npm run lint` — ESLint (`9.x`) kontrolü
- `npm run typecheck` — TypeScript (`strict: true`) tip kontrolü
- `npm run build` — Production derleme testi
- `npm run check:prod` — `v1.0.0` üretim hazırlık doğrulaması
- `npm run format:check` — Prettier biçim kontrolü
