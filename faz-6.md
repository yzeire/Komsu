# Faz 6: Konum Bazlı Keşif, Harita Görünümü ve Hibrit Arama

> **Amaç:** Kullanıcıların yakın çevrelerindeki eşyaları mesafe, kategori, doğal dil araması ve harita üzerinden hızla keşfetmesini sağlamak.
> **Ön Koşul:** `faz-5.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] PostGIS `ST_DWithin` kullanarak yarıçap (500m, 1km, 3km, 5km) bazlı yakın çevre eşya listeleme sorgularının yazılması
- [ ] Hibrit Arama: Anahtar kelime + kategori filtresi + `pgvector` doğal dil semantik aramanın ("hafta sonu kamp için mat ve çadır") birleştirilmesi
- [ ] Leaflet `1.9.4` / `react-leaflet` `5.0.x` ile etkileşimli harita görünümü (tam adres pini yerine gizlilik korumalı yarıçap çemberi)
- [ ] Keşif sayfasında Server Components, cursor-based pagination ve arama girdilerinde `300ms` debounce uygulanması
- [ ] Eşya detay sayfası: optimize görsel galerisi, komşu güven kartı, müsaitlik durumu ve hızlı talep butonu

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Harita API yanıtlarında tam ev koordinatı asla dönmüyor; arama parametreleri Zod ile doğrulanıyor
- [ ] **Performans ve Hız:** Harita bileşeni `next/dynamic` (`ssr: false`) ile lazy-load ediliyor; görseller `next/image` ile sunuluyor
- [ ] **Kullanıcı Deneyimi (UX):** Sonuç bulunamadığında yarıçapı genişletme veya "İhtiyaç İlanı Aç" önerisi sunan `Empty State` çıkıyor
- [ ] **Front-End Tasarım Kalitesi:** Liste/Harita görünüm geçişi, filtre çipleri ve eşya kartları görsel hiyerarşiye uygun

## Tamamlanma Kriteri (Definition of Done)
- [ ] Konum filtreli ve doğal dil aramalı keşif deneyimi doğrulanıp GitHub PR ile birleştirildi.
