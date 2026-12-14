# Faz 11: Performans Optimizasyonu, SEO, PWA ve Uçtan Uca Testler

> **Amaç:** Uygulamanın hız, erişilebilirlik, mobil uygulama hissi (PWA) ve test kapsaması hedeflerini eksiksiz karşılamasını sağlamak.
> **Ön Koşul:** `faz-10.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] `@next/bundle-analyzer` ile istemci JS paket boyutunun küçültülmesi; Core Web Vitals doğrulaması (LCP < 2.5s, CLS < 0.1, INP < 200ms)
- [ ] Dinamik SEO metadata (`generateMetadata`), OpenGraph paylaşım kartları ve `sitemap.xml` / `robots.txt` oluşturulması
- [ ] PWA (Progressive Web App) `manifest.ts` ve mobil ana ekrana ekleme desteğinin yapılandırılması
- [ ] Vitest `3.0.x` ile iş mantığı, doğrulama ve durum makinesi birim testlerinin yazılması (kritik akışlarda %80+ kapsama)
- [ ] Playwright `1.50.x` ile E2E testler: Kayıt -> Eşya Ekle -> Ara -> Talep Et -> Mesajlaş -> İade Et -> Puanla

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** `npm audit` üzerinde kritik/yüksek güvenlik açığı bulunmadığı doğrulandı
- [ ] **Performans ve Hız:** Lighthouse Performans ve Best Practices skorları >= 90 seviyesine ulaştı
- [ ] **Kullanıcı Deneyimi (UX):** Lighthouse Erişilebilirlik (Accessibility) skoru >= 95; tüm E2E kullanıcı yolculukları pürüzsüz
- [ ] **Front-End Tasarım Kalitesi:** Farklı ekran boyutlarında (360px mobil -> 1440px masaüstü) taşma veya kayma olmadığı doğrulandı

## Tamamlanma Kriteri (Definition of Done)
- [ ] Tüm Vitest ve Playwright testleri CI üzerinde yeşil geçiyor ve değişiklikler GitHub PR ile birleştirildi.
