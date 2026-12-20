# Değişiklik Günlüğü (CHANGELOG)

Bu proje [Semantic Versioning](https://semver.org/) standardını takip eder.

## [1.0.0] — 2026-12-20

KOMŞU platformunun 12 fazlık ilk kararlı canlı sürümü (`v1.0.0`).

### Eklenenler (Faz 1 – Faz 12)
- **Faz 1 — Altyapı & Güvenlik Temelleri:** Next.js 15 (App Router), React 19, TypeScript `strict`, Tailwind CSS 4, ESLint/Prettier/Husky ve HTTP güvenlik başlıkları (CSP, HSTS, X-Frame-Options).
- **Faz 2 — Veritabanı & RLS:** Supabase PostgreSQL 16 + PostGIS 3.4 + `pgvector` Prisma şeması, `GIST`/`HNSW` indeksleri, tüm tablolarda `ENABLE + FORCE ROW LEVEL SECURITY`, Zod şemaları ve Upstash Redis rate limiting.
- **Faz 3 — Kimlik Doğrulama, Profil & KVKK:** Supabase Auth (e-posta + Google OAuth PKCE), 2 adımlı gizlilik korumalı onboarding (~500m konum bulanıklaştırma), komşu güven rozetleri, KVKK aydınlatma metni, JSON veri dışa aktarma ve kalıcı hesap silme.
- **Faz 4 — Tasarım Sistemi & Çekirdek UI:** WCAG 2.1 AA uyumlu Light/Dark tasarım token'ları, `/tasarim-sistemi` vitrini, özelleştirilmiş UI bileşenleri (`Dialog`, `Sheet`, `Toast`, `EmptyState`, `Skeleton`, `SafeUserText`) ve mobil alt gezinme çubuğu.
- **Faz 5 — Eşya Ekleme & Gemini Vision AI:** 3 adımlı eşya paylaşım sihirbazı, istemci WebP sıkıştırma, magic-byte görsel doğrulama, Google Gemini Vision ile otomatik Türkçe başlık/kategori/açıklama ve 768 boyutlu `pgvector` embedding üretimi.
- **Faz 6 — Konum Bazlı Keşif, Harita & Hibrit Arama:** PostGIS `ST_DWithin` yarıçap filtreleme (`500m`–`5km`), `pgvector` semantik hibrit arama, lazy-loaded gizlilik korumalı Leaflet haritası ve cursor-based pagination.
- **Faz 7 — Ödünç Talebi & Takvim Yönetimi:** Deterministik durum makinesi (`PENDING -> APPROVED/REJECTED -> HANDED_OVER -> RETURNED/CANCELLED`), çakışma korumalı müsaitlik takvimi ve HMAC-SHA256 6 haneli tek kullanımlık teslim/iade doğrulama kodu.
- **Faz 8 — Gerçek Zamanlı Mesajlaşma & Bildirimler:** Supabase Realtime sohbet odaları, XSS/BiDi sanitizasyonu, uygulama içi bildirim merkezi, e-posta (Resend) ve günlük iade hatırlatma cron uç noktası.
- **Faz 9 — Akıllı Eşleştirme, İhtiyaç Panosu & Etki Sayacı:** `/ihtiyaclar` ihtiyaç ilanları panosu, `pgvector` + coğrafi mesafe tabanlı otomatik eşleştirme, kişiselleştirilmiş öneriler ve CO₂/tasarruf etki sayacı.
- **Faz 10 — Değerlendirme, Moderasyon & OWASP Denetimi:** İade sonrası çift taraflı puanlama, DB tetikleyicili denormalize güven puanı, Gemini AI içerik moderasyonu, `/moderasyon` paneli ve OWASP Top 10 denetim raporu (`SECURITY_AUDIT.md`).
- **Faz 11 — Performans, SEO, PWA & E2E Testler:** Bundle analyzer (`103 kB` shared First Load JS), dinamik SEO/OpenGraph/`sitemap.xml`/`robots.txt`, PWA `manifest.ts` + Service Worker, Vitest %94+ kapsama ve Playwright E2E test paketi.
- **Faz 12 — Canlıya Alma, İzleme & Pilot Geri Bildirim:** `vercel.json` (`fra1` + Cron), `/api/health` sağlık kontrolü, PII maskeli Sentry Envelope hata izleme (`src/instrumentation.ts`), gizlilik dostu Vercel Analytics & Speed Insights, kullanıcı geri bildirim butonu (`POST /api/feedback`), yedekleme/rollback operasyon rehberi ve `v1.1` pilot backlog'u.
