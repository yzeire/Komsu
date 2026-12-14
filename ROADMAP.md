# KOMŞU — Proje Yol Haritası (Ana İndeks)

> **Proje Vizyonu:** KOMŞU, insanların yakın çevrelerinde bulunan kullanılabilir eşyaları birbirleriyle paylaşmasını sağlayan yapay zekâ destekli, güven odaklı bir komşuluk dayanışma platformudur. Kullanılmayan eşyaların ihtiyaç sahiplerine ulaştırılmasını, gereksiz tüketimin azaltılmasını ve mahalle kültürünün dijital ortama taşınmasını hedefler.

---

## 1. Token Dostu (Modüler) Yol Haritası Yapısı

Bağlam şişmesini (context bloat) önlemek ve yapay zekâ destekli geliştirmede maksimum doğruluk/token verimliliği sağlamak amacıyla yol haritası **modüler** olarak ayrılmıştır:
- Bu dosya (`ROADMAP.md`) yalnızca genel mimariyi, teknoloji sürümlerini, 4 temel ilkeyi ve faz durum indeksini tutar.
- Her fazın ayrıntılı TODO görevleri ve ilke kontrolleri ayrı dosyalarda (`faz-1.md` ... `faz-12.md`) yer alır.
- **AI Çalışma Kuralı:** Geliştirme sırasında aynı anda yalnızca `ROADMAP.md` ve üzerinde çalışılan aktif `faz-X.md` dosyası bağlama yüklenir.

---

## 2. Teknoloji Yığını ve Sabitlenmiş Sürümler

| Katman | Teknoloji | Sürüm | Kullanım Amacı |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js (App Router) | `15.1.x` | SSR/ISR, Server Actions, API Route Handlers |
| **UI Kütüphanesi** | React & React DOM | `19.0.x` | Bileşen mimarisi ve Server Components |
| **Dil** | TypeScript | `5.7.x` | Uçtan uca tip güvenliği (`strict: true`) |
| **Stil & Tasarım** | Tailwind CSS | `4.0.x` | Utility-first tasarım sistemi ve tema yönetimi |
| **Bileşen Kütüphanesi** | shadcn/ui (Radix UI) + Lucide React | `0.469.x` | Erişilebilir (WCAG 2.1 AA) UI bileşenleri ve ikonlar |
| **Veritabanı & BaaS** | Supabase (PostgreSQL + PostGIS + pgvector) | PG `16` / PostGIS `3.4` | Konum bazlı sorgular, vektör arama, Auth, Realtime, Storage |
| **ORM** | Prisma | `6.2.x` | Şema yönetimi, migration ve tip güvenli sorgular |
| **Yapay Zekâ** | Google Gemini API (`@google/genai`) | `0.3.x` | Görselden eşya tanıma, semantik arama, moderasyon |
| **Harita** | Leaflet & React-Leaflet | `1.9.4` / `5.0.x` | Gizlilik korumalı mahalle/yarıçap haritası |
| **Doğrulama & Güvenlik** | Zod + Upstash Ratelimit | `3.24.x` / `2.0.x` | Girdi doğrulama, API hız sınırlama |
| **Test & Kalite** | Vitest + Playwright + ESLint + Prettier | `3.0.x` / `1.50.x` / `9.x` | Birim, entegrasyon ve E2E testler |
| **CI/CD & Hosting** | GitHub Actions + Vercel | — | Otomatik test, önizleme ve canlı dağıtım |

---

## 3. Önceliklendirilen 4 Temel Mühendislik İlkesi

Tüm faz dosyaları (`faz-1.md` – `faz-12.md`) ve `.cursor/rules/` kural seti aşağıdaki 4 ilkeyi zorunlu kılar:

1. **Güvenlik (Security):** En az ayrıcalık ilkesi, Supabase RLS (Row-Level Security), Zod ile sunucu taraflı girdi doğrulama, tam ev adresi yerine bulanıklaştırılmış konum (~500m yarıçap), XSS/CSRF koruması, rate limiting ve KVKK uyumu (`.cursor/rules/01-security.mdc`).
2. **Performans ve Hız (Performance & Speed):** Server Components ile minimum istemci JS, görsellerde WebP + `next/image`, PostGIS `GIST` ve `pgvector` `HNSW` indeksleri, cursor-based pagination ve Core Web Vitals (LCP < 2.5s, CLS < 0.1, INP < 200ms) hedefleri (`.cursor/rules/02-performance.mdc`).
3. **Kullanıcı Deneyimi (UX):** 3 adımda AI destekli eşya ekleme, anlık görsel geri bildirim (optimistic UI / skeleton), yönlendirici `Empty State`, WCAG 2.1 AA klavye erişilebilirliği ve mobil-öncelikli akışlar (`.cursor/rules/03-ux.mdc`).
4. **Front-End Tasarım Kalitesi (Design Quality):** Sıcak ve güven veren mahalle estetiği, tutarlı tasarım token'ları, Dark/Light mod kontrast uyumu ve akıcı mikro-etkileşimler (`.cursor/rules/04-frontend-design.mdc`).

---

## 4. Faz İndeksi (Genel İlerleme Takibi)

- [x] **Faz 1:** [Proje Kurulumu, GitHub Altyapısı ve Geliştirme Ortamı](./faz-1.md)
- [ ] **Faz 2:** [Veritabanı Mimarisi, PostGIS & pgvector ve Güvenlik Temelleri](./faz-2.md)
- [ ] **Faz 3:** [Kimlik Doğrulama, Profil ve Komşuluk Güven Sistemi](./faz-3.md)
- [ ] **Faz 4:** [Tasarım Sistemi (Design System) ve Çekirdek UI/UX Bileşenleri](./faz-4.md)
- [ ] **Faz 5:** [Eşya Ekleme Akışı ve Yapay Zekâ Destekli Görsel Tanıma](./faz-5.md)
- [ ] **Faz 6:** [Konum Bazlı Keşif, Harita Görünümü ve Hibrit Arama](./faz-6.md)
- [ ] **Faz 7:** [Ödünç Alma / Paylaşım Talebi ve Takvim Yönetimi](./faz-7.md)
- [ ] **Faz 8:** [Gerçek Zamanlı Mesajlaşma ve Bildirim Sistemi](./faz-8.md)
- [ ] **Faz 9:** [Yapay Zekâ Akıllı Eşleştirme, İhtiyaç İlanları ve Öneri Motoru](./faz-9.md)
- [ ] **Faz 10:** [Değerlendirme, Raporlama, Moderasyon ve Güvenlik Denetimi](./faz-10.md)
- [ ] **Faz 11:** [Performans Optimizasyonu, SEO, PWA ve Uçtan Uca Testler](./faz-11.md)
- [ ] **Faz 12:** [Canlıya Alma (Deployment), İzleme ve Sürekli İyileştirme](./faz-12.md)
