# Faz 2: Veritabanı Mimarisi, PostGIS & pgvector ve Güvenlik Temelleri

> **Amaç:** Konum bazlı sorgular, vektör tabanlı AI araması ve çok katmanlı güvenlik altyapısını kurmak.
> **Ön Koşul:** `faz-1.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] Supabase projesinin oluşturulması; PostgreSQL `16` üzerinde `postgis` (`3.4`) ve `vector` (`pgvector`) eklentilerinin aktifleştirilmesi
- [ ] Prisma `6.2.x` şemasının tasarlanması: `User`, `Item`, `ItemImage`, `BorrowRequest`, `Message`, `Review`, `NeedRequest`, `Report`
- [ ] Coğrafi sorgular için `GIST` indeksi ve semantik arama için `HNSW` vektör indeksinin tanımlanması
- [ ] Tüm tablolar için Supabase Row-Level Security (RLS) politikalarının yazılması ve test edilmesi
- [ ] Next.js `next.config.ts` içinde güvenlik başlıklarının (`CSP`, `X-Frame-Options`, `Referrer-Policy`, `HSTS`) yapılandırılması
- [ ] API rotaları ve Server Actions için Upstash Ratelimit (`2.0.x`) altyapısının kurulması

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** RLS tüm tablolarda aktif; Zod `3.24.x` doğrulama katmanı ve rate limit yardımcı fonksiyonları hazır
- [ ] **Performans ve Hız:** Konum ve vektör indeksleri (`GIST`, `HNSW`) sorgu planı (`EXPLAIN ANALYZE`) ile doğrulandı
- [ ] **Kullanıcı Deneyimi (UX):** Rate limit ve doğrulama hataları kullanıcıya anlaşılır Türkçe mesajlarla dönecek yapıda kurgulandı
- [ ] **Front-End Tasarım Kalitesi:** Veritabanı durum/enum değerleri UI rozet (badge) ve durum renkleriyle birebir eşleştirildi

## Tamamlanma Kriteri (Definition of Done)
- [ ] İlk migration çalıştırıldı, RLS testleri geçti ve değişiklikler GitHub PR ile birleştirildi.
