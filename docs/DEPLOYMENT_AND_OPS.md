# KOMŞU — Canlıya Alma (Deployment), Yedekleme ve Acil Geri Dönüş (Rollback) Rehberi

> **Sürüm:** `v1.0.0`  
> **Hedef Altyapı:** Vercel (Bölge: `fra1` — Frankfurt) + Supabase (PostgreSQL 16 + PostGIS 3.4 + pgvector) + Upstash Redis + Google Gemini API + Sentry + Vercel Analytics

---

## 1. Production Ortam Değişkenleri ve Gizli Anahtar İzolasyonu

Tüm ortam değişkenleri `.env.example` içinde tanımlıdır. **Kural:** Hiçbir sunucu sırrına `NEXT_PUBLIC_` öneki verilmez; bu kural `src/lib/env.server.ts` içindeki `validateProductionEnv()` tarafından otomatik denetlenir.

| Değişken | Kapsam | Zorunlu | Açıklama |
| :--- | :--- | :---: | :--- |
| `NEXT_PUBLIC_APP_URL` | Client + Server | Evet | Canlı HTTPS alan adı (`https://komsu.app`) |
| `NEXT_PUBLIC_APP_VERSION` | Client + Server | Evet | Sürüm etiketi (`1.0.0`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Client + Server | Evet | Supabase Production proje URL'i |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client + Server | Evet | RLS ile korunan herkese açık Supabase Anon anahtarı |
| `NEXT_PUBLIC_SENTRY_DSN` | Client + Server | Önerilen | İstemci hata raporlama DSN'i (PII maskeli) |
| `NEXT_PUBLIC_ENABLE_ANALYTICS` | Client + Server | Evet | Gizlilik dostu Vercel Analytics/Speed Insights (`true`) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Sadece Server** | Evet | Yalnızca sunucu içi yönetim/KVKK silme işlemlerinde kullanılır |
| `DATABASE_URL` | **Sadece Server** | Evet | Supabase Connection Pooler (PgBouncer `6543`) URL'i |
| `DIRECT_URL` | **Sadece Server** | Evet | Prisma migration doğrudan bağlantısı (`5432`) |
| `GEMINI_API_KEY` | **Sadece Server** | Evet | Google Gemini Vision, Embedding ve Moderasyon anahtarı |
| `UPSTASH_REDIS_REST_URL` | **Sadece Server** | Evet | Upstash Redis REST uç noktası (rate limiting) |
| `UPSTASH_REDIS_REST_TOKEN` | **Sadece Server** | Evet | Upstash Redis gizli erişim belirteci |
| `RESEND_API_KEY` | **Sadece Server** | Önerilen | İşlemsel bildirim e-postaları (Resend) |
| `NOTIFICATION_EMAIL_FROM` | **Sadece Server** | Önerilen | Gönderici e-posta başlığı |
| `RETURN_REMINDER_CRON_SECRET` | **Sadece Server** | Evet | Günlük iade hatırlatma Cron yetkilendirme sırrı |
| `MODERATOR_EMAILS` | **Sadece Server** | Önerilen | `/moderasyon` paneline yetkili e-posta listesi (virgülle ayrılmış) |
| `SENTRY_DSN` | **Sadece Server** | Önerilen | Sunucu (`instrumentation.ts`) hata izleme DSN'i |
| `SENTRY_ENVIRONMENT` | **Sadece Server** | Önerilen | İzleme ortam etiketi (`production`) |

---

## 2. Supabase Production Kurulum Adımları

1. **Proje Oluşturma:** Supabase üzerinde Avrupa (`eu-central-1` / Frankfurt) bölgesinde Production projesi oluşturun.
2. **Eklentileri Doğrulama:** PostgreSQL 16 üzerinde `postgis` (3.4+) ve `vector` (`pgvector`) eklentilerinin aktif olduğunu doğrulayın.
3. **Migration ve RLS Uygulama:**
   ```bash
   npx prisma migrate deploy
   ```
   Bu komut tüm şema değişikliklerini, PostGIS `GIST` ve `pgvector` `HNSW` indekslerini, `ENABLE + FORCE ROW LEVEL SECURITY` politikalarını ve `trg_reviews_sync_user_aggregates` tetikleyicisini uygular.
4. **Storage Bucket:** `item-images` bucket'ını oluşturun (`5 MB` boyut sınırı, yalnızca `image/jpeg`, `image/png`, `image/webp` MIME türleri) ve yalnızca `<owner_uuid>/...` yoluna yazma izni veren RLS politikasını doğrulayın.
5. **Auth Redirect URL'leri:** Supabase Dashboard -> Authentication -> URL Configuration altında:
   - Site URL: `https://komsu.app`
   - Redirect URLs: `https://komsu.app/api/auth/callback`
6. **İndeks Doğrulaması:** `supabase/sql/verify_indexes_explain.sql` dosyasını SQL Editor'de çalıştırarak `Index Scan` kullanımını onaylayın.

---

## 3. Vercel Dağıtım ve İzleme Kurulumu

Proje kökündeki `vercel.json` aşağıdaki üretim ayarlarını tanımlar:
- **Bölge:** `fra1` (Türkiye kullanıcıları için en düşük gecikme)
- **Derleme Komutu:** `npm run db:generate && npm run build`
- **Cron Job:** Her gün 07:00 UTC'de `/api/notifications/return-reminders` (iade hatırlatmaları)
- **Sağlık Kontrolü (Health Check):** `GET /api/health` — gizli anahtar sızdırmadan sürüm (`1.0.0`), uptime ve servis yapılandırma durumunu (`Cache-Control: no-store`) döner.

### İzleme & Gizlilik Dostu Analitik
- **Hata İzleme (Sentry):**
  - Sunucu hataları `src/instrumentation.ts` (`onRequestError`) üzerinden otomatik olarak `src/lib/monitoring/sentry.ts` ile Sentry Envelope API'sine iletilir.
  - İstemci/rota hataları `src/app/error.tsx` ve `src/app/global-error.tsx` üzerinden raporlanır.
  - **KVKK / PII Maskeleme:** `scrubSensitiveData()` fonksiyonu gönderimden önce e-posta, telefon numarası, Bearer token, şifre, teslim kodu ve ham koordinat alanlarını otomatik olarak `[REDACTED]` ile maskeler.
- **Performans & Kullanım Analitiği (Vercel Analytics & Speed Insights):**
  - `src/components/monitoring/telemetry-provider.tsx` çerezsiz (cookie-free) çalışır.
  - `scrubAnalyticsEvent()` `/moderasyon` ve `/profil/kvkk` rotalarını tamamen dışarıda bırakır ve URL sorgu parametrelerindeki hassas anahtarları (`token`, `code`, `email`, `lat`, `lng`) maskeler.

---

## 4. Veritabanı Yedekleme (Backup) Prosedürü

### 4.1 Otomatik Yedekleme (Supabase)
- **Günlük Yedekleme (Daily Backups):** Supabase Production projesinde her 24 saatte bir otomatik tam yedek alınır (en az 7 gün saklama).
- **Point-in-Time Recovery (PITR):** Pro+ katmanında WAL arşivleme ile saniye hassasiyetinde geri dönüş (RPO < 5 dk, RTO < 30 dk).

### 4.2 Manuel Şifreli Yedek Alma (Kritik Migration Öncesi Zorunlu)
Her şema değişikliği veya majör sürüm öncesinde doğrudan `DIRECT_URL` üzerinden sıkıştırılmış yedek alınır:

```bash
# 1. Şema + veri yedeği (custom format)
pg_dump "$DIRECT_URL" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="komsu_backup_$(date +%Y%m%d_%H%M%S).dump"

# 2. Yedek bütünlüğü doğrulama (tablo listesini oku)
pg_restore --list "komsu_backup_<tarih>.dump" | head -n 40
```

> **Güvenlik Notu:** Yedek dosyaları ASLA Git deposuna eklenmez; yalnızca şifreli (AES-256 / GPG) soğuk depolamada saklanır ve 30 gün sonra imha edilir (KVKK veri saklama politikası).

### 4.3 Aylık Geri Yükleme Tatbikatı (Restore Drill)
Ayda bir kez en son yedek geçici bir staging veritabanına geri yüklenir:
```bash
pg_restore --dbname="$STAGING_DIRECT_URL" --clean --if-exists "komsu_backup_<tarih>.dump"
```
Ardından RLS politikaları, PostGIS/pgvector indeksleri ve `/api/health` uç noktası doğrulanır.

---

## 5. Acil Durum Geri Dönüş (Rollback) Prosedürü

### 5.1 Uygulama Katmanı Anlık Rollback (Vercel — < 60 saniye)
Canlı sürümde kritik hata (5xx artışı, auth kırılması veya Core Web Vitals gerilemesi) tespit edilirse:
1. Vercel Dashboard -> Deployments -> bir önceki kararlı (`Ready`) dağıtımı seçin -> **Instant Rollback** tıklayın.
2. Alternatif CLI:
   ```bash
   vercel rollback <previous-deployment-url> --yes
   ```
3. `GET https://komsu.app/api/health` yanıtının `200 OK` döndüğünü doğrulayın.

### 5.2 Veritabanı Migration Rollback / Forward-Fix
Prisma üretimde veri kaybını önlemek için **ileri düzeltme (forward-fix)** yaklaşımını önerir:
1. **Şema geriye uyumluysa (expand-contract):** Yalnızca Vercel uygulamasını bir önceki sürüme geri alın; veritabanı şeması yeni sütunlarla uyumlu kalır.
2. **Hatalı migration yarım kaldıysa:**
   ```bash
   npx prisma migrate resolve --rolled-back "<migration_name>"
   ```
3. **Veri bütünlüğü bozulduysa:** Supabase PITR ile olaydan 1 dakika öncesine dönün veya son doğrulanmış `pg_dump` yedeğini geri yükleyin.

### 5.3 Olay Müdahale Kontrol Listesi (Incident Runbook)
1. **Tespit:** Sentry uyarısı veya `/api/health` başarısızlığı.
2. **Sınırlandırma:** Vercel Instant Rollback uygulayın; gerekirse ilgili API anahtarını (örn. `GEMINI_API_KEY`) döndürün.
3. **Doğrulama:** Ana sayfa, `/kesfet`, `/giris` ve `/api/health` duman testlerini çalıştırın.
4. **Kök Neden Analizi (Post-mortem):** 48 saat içinde hatayı yeniden üreten Vitest/Playwright regresyon testi ekleyip yeni PR açın.
