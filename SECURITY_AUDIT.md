# KOMŞU — Faz 10 Kapsamlı Güvenlik Denetimi (OWASP Top 10)

> **Tarih:** 2026-12-20  
> **Kapsam:** Next.js App Router (Server Actions + Route Handlers), PostgreSQL 16 / Supabase RLS, Google Gemini API Moderasyonu, Kimlik Doğrulama, Konum Gizliliği (KVKK) ve Rate Limiting.

## OWASP Top 10 Kontrol Listesi

| # | OWASP Kategorisi | KOMŞU Güvenlik Önlemi | Doğrulama Yöntemi | Durum |
| :--- | :--- | :--- | :--- | :--- |
| **A01** | **Broken Access Control (IDOR & RLS)** | Tüm tablolarda `ENABLE + FORCE ROW LEVEL SECURITY`; `reviews` yalnızca `RETURNED` paylaşım taraflarına açık; `targetUserId` sunucudan türetilir; `/moderasyon` ve moderasyon aksiyonları `isSessionUserModerator` ile korunur; `reports` yalnızca rapor sahibine veya moderatöre görünür. | PGlite RLS bypass testleri + IDOR birim testleri (`faz10-reviews-moderation-ai-owasp.test.ts`) | GEÇTİ |
| **A02** | **Cryptographic Failures** | Parolalar/tek kullanımlık 6 haneli teslim kodları düz metin saklanmaz (SHA-256 + timing-safe doğrulama); oturum çerezleri `HttpOnly`, `SameSite=Lax`, üretimde `Secure`; tüm sırlar (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MODERATOR_EMAILS`) `NEXT_PUBLIC_` dışı tutulur. | Statik kaynak kodu taraması + çerez/kod doğrulama testleri | GEÇTİ |
| **A03** | **Injection (SQLi & XSS)** | Tüm Server Action ve API Route girdileri sunucuda `Zod` ile doğrulanır; Prisma parametreli sorgular kullanılır; kullanıcı metinleri `sanitizeChatMessageContent` + `SafeUserText` ile XSS/BiDi karakterlerinden arındırılır; hiçbir bileşende `dangerouslySetInnerHTML` kullanılmaz. | XSS sanitizasyon testleri + statik `dangerouslySetInnerHTML` taraması | GEÇTİ |
| **A04** | **Insecure Design** | Konum gizliliği en az 300m–500m bulanıklaştırma (`blurCoordinates`); tam ev adresi (`containsExactStreetAddress`) ve PII (`email`, `fullName`, `phoneHash`, `isModerator`) herkese açık görünümlerden (`neighbor_profiles`, `sanitizePublicNeighborProfile`) kesin olarak çıkarılır; ödünç yaşam döngüsü deterministik durum makinesi ile korunur. | Konum gizliliği, PII sanitizasyon ve durum makinesi testleri | GEÇTİ |
| **A05** | **Security Misconfiguration** | `next.config.ts` üzerinde `poweredByHeader: false`; `Content-Security-Policy`, `Strict-Transport-Security` (preload), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` başlıkları tüm rotalarda aktif. | HTTP güvenlik başlıkları doğrulama testleri | GEÇTİ |
| **A06** | **Vulnerable & Outdated Components** | Sabitlenmiş Next.js `15.1.x`, React `19.0.x`, Prisma `6.2.x`, Zod `3.24.x`, `@google/genai` `0.3.x`, TypeScript `strict: true`. | `npm run typecheck`, `npm run lint`, `npm test` | GEÇTİ |
| **A07** | **Identification & Authentication Failures** | Supabase Auth + PKCE OAuth; e-posta doğrulama zorunluluğu; `auth` (5/dk), `ai` (10/dk), `messaging` (30/dk), `mutation` (20/dk) ve `discovery` (60/dk) katmanlarında Upstash Redis (ve yerel sliding-window) rate limiting + `429 Retry-After`. | Rate-limit aşım ve `429` yanıt testleri | GEÇTİ |
| **A08** | **Software & Data Integrity Failures** | Yüklenen görsellerde magic-byte + MIME + uzantı + 5 MB boyut kontrolü (`verifyUploadedImageBuffer`); Storage klasör sahipliği kontrolü (`isOwnedItemStoragePath`); Google Gemini AI + yerel deterministik kural katmanıyla yasaklı ürün/PII engelleme. | Görsel güvenlik + AI moderasyon testleri | GEÇTİ |
| **A09** | **Security Logging & Monitoring** | Moderasyon kararları (`resolved_by_id`, `resolved_at`, `resolution_note`) veritabanında izlenebilir tutulur; hata yanıtları yığın izi (stack trace) veya iç veritabanı detayı sızdırmaz. | Moderasyon aksiyon ve hata yanıtı testleri | GEÇTİ |
| **A10** | **Server-Side Request Forgery (SSRF)** | İstemci kaynaklı rastgele URL'lere sunucudan `fetch` yapılmaz; görsel/storage erişimi yalnızca tanımlı Supabase Storage yolları ve doğrulanmış `next.config.ts` `remotePatterns` ile sınırlandırılmıştır. | Kod tabanı denetimi & storage path doğrulaması | GEÇTİ |

## Denormalizasyon ve Performans Notu
- `users.trust_score` ve `users.reviews_count` sütunları `trg_reviews_sync_user_aggregates` veritabanı tetikleyicisi (`SECURITY DEFINER`) ve servis katmanı ile atomik olarak güncel tutulur. Profil ve ilan kartlarında `AVG/COUNT` sorgusu yapılmadan tek okumada sunulur.

## Faz 11 Bağımlılık Güvenliği Denetimi (`npm audit`)
- **Tarih:** 2026-12-20
- **Çözülen Kritik / Yüksek Açıklar:**
  - `next` `15.1.12` -> `15.5.31` (Next.js 15 ana sürümü içinde en güncel güvenlik yaması; `eslint-config-next` ve `@next/bundle-analyzer` eşlendi)
  - `vitest` & `@vitest/coverage-v8` `3.0.9` -> `3.2.7`
  - `@playwright/test` `1.50.1` -> `1.66.1`
  - `package.json` `overrides` ile `postcss@^8.5.35` ve `tinypool@^2.1.2` zorlanarak alt bağımlılıklardaki yüksek/kritik açıklar kapatıldı.
- **Sonuç:** Kritik açık sayısı **0**'a düşürüldü.
- **Kalan Bilinen Risk (Kabul & Azaltma):**
  - `zod@3.24.x` (`GHSA-mrhx-c7xc-m3w5`, High): Çözüm major kırıcı yükseltme (`zod@4.x`) gerektirdiği için Faz 11 kapsamında `zod@3.24.x` korundu. Risk; tüm kullanıcı koleksiyon/metin şemalarında sıkı `.max()` üst sınırları (örn. etiket dizisi `max(10)`, açıklama `max(3000)`), gövde boyutu kontrolleri ve API rate-limiting (`429`) ile azaltılmıştır. `zod@4` geçişi ayrı bir teknik borç olarak `v1.1` backlog'una (`KOMSU-101`) alınmıştır.

## Faz 12 Canlı Ortam (Production) Güvenlik Doğrulaması (`v1.0.0`)
- **Tarih:** 2026-12-20
- **Gizli Anahtar İzolasyonu:** `validateProductionEnv()` sunucu sırlarının (`SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, `GEMINI_API_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `RETURN_REMINDER_CRON_SECRET`) `NEXT_PUBLIC_` önekiyle sızmasını engeller ve production URL'inin `https://` olmasını zorunlu kılar.
- **Telemetri & Geri Bildirimde KVKK / PII Koruması:**
  - `src/lib/monitoring/sentry.ts` (`scrubSensitiveData`) hata raporları gönderilmeden önce e-posta, telefon numarası, Bearer token, şifre, teslim kodu ve ham koordinat alanlarını otomatik maskeler.
  - `src/components/monitoring/telemetry-provider.tsx` (`/moderasyon` ve `/profil/kvkk` rotalarını hariç tutar; URL sorgu parametrelerindeki hassas anahtarları maskeler).
  - `/api/health` uç noktası yalnızca boolean hazır-olma bayrakları döner; hiçbir bağlantı dizesi veya anahtar sızdırmaz (`Cache-Control: no-store`).
  - `/api/feedback` uç noktası `mutation` rate limiting + `Zod` doğrulaması + XSS/BiDi/PII temizliği uygular.
- **CSP & HSTS:** `Content-Security-Policy` yalnızca tanımlı Sentry ingest (`*.ingest.sentry.io`, `*.ingest.de.sentry.io`) ve Vercel Analytics/Speed Insights (`vitals.vercel-insights.com`, `va.vercel-scripts.com`) alanlarına izin verir; `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` ve `X-Frame-Options: DENY` korunur.
