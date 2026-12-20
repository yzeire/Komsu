# KOMŞU — Katkı Rehberi (CONTRIBUTING)

KOMŞU'ya katkıda bulunmak istediğiniz için teşekkürler! Bu rehber, projenin **4 Temel Mühendislik İlkesini** koruyarak güvenli, hızlı ve tutarlı katkılar yapmanız için hazırlanmıştır.

---

## 1. Geliştirme Ortamı Kurulumu

**Gereksinimler:** Node.js `22+`, npm `10+`, Git.

```bash
git clone https://github.com/yzeire/Komsu.git
cd Komsu
cp .env.example .env.local
npm install
npm run db:generate
npm run dev
```

---

## 2. 4 Temel Mühendislik İlkesi (Tüm PR'larda Zorunlu)

1. **Güvenlik:**
   - Tüm Server Action ve API Route girdileri sunucuda `Zod` ile doğrulanmalıdır.
   - Hiçbir sunucu sırrı (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` vb.) `NEXT_PUBLIC_` önekiyle tanımlanmamalıdır.
   - Tam ev adresi, e-posta, telefon veya ham koordinatlar herkese açık API/UI katmanına sızdırılmamalıdır (~500m bulanıklaştırılmış konum kuralı).
   - `dangerouslySetInnerHTML` kullanılmamalı; kullanıcı metinleri `SafeUserText` ile işlenmelidir.
2. **Performans ve Hız:**
   - Varsayılan olarak React Server Components (RSC) kullanın; `"use client"` sınırını en küçük etkileşimli bileşene indirin.
   - Ağır istemci bileşenlerini (örn. harita) `next/dynamic` (`ssr: false`) ile lazy-load edin.
   - Core Web Vitals hedeflerini koruyun: LCP < 2.5s, CLS < 0.1, INP < 200ms.
3. **Kullanıcı Deneyimi (UX):**
   - Etkileşimli dokunma hedefleri en az `44x44px` (`min-h-11 min-w-11`) olmalıdır.
   - Her liste için `Skeleton` yükleme durumu ve yönlendirici `EmptyState` sağlayın.
   - WCAG 2.1 AA klavye erişilebilirliği ve anlamlı Türkçe hata mesajları kullanın.
4. **Front-End Tasarım Kalitesi:**
   - Renk ve boşluklarda tasarım token'larını (`bg-surface`, `text-foreground`, `border-border`, `bg-primary`) kullanın; Light ve Dark modda kontrast oranını (>= 4.5:1) koruyun.

---

## 3. Dal (Branch) ve Commit Kuralları

- Ana dallar: `main` (canlı sürüm) ve `develop` (entegrasyon).
- Yeni özellik veya hata düzeltmeleri için anlamlı dallar açın:
  - `feat/<kısa-açıklama>`
  - `fix/<kısa-açıklama>`
  - `docs/<kısa-açıklama>`
- [Conventional Commits](https://www.conventionalcommits.org/) biçimini kullanın:
  - `feat(discovery): add neighborhood radius filter`
  - `fix(borrow): prevent overlapping return dates`
  - `docs(ops): update backup and rollback runbook`

---

## 4. Pull Request Öncesi Kalite Kapısı

PR açmadan önce aşağıdaki komutların tamamının yeşil geçtiğinden emin olun:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run test:e2e
npm run check:prod
```

---

## 5. Güvenlik Açığı Bildirimi

Bir güvenlik açığı keşfederseniz lütfen herkese açık Issue açmak yerine proje sorumlularıyla doğrudan iletişime geçin ve ilgili ayrıntıları gizli tutun.
