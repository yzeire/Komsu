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
