# Faz 4: Tasarım Sistemi (Design System) ve Çekirdek UI/UX Bileşenleri

> **Amaç:** KOMŞU platformunun sıcak mahalle kültürünü yansıtan, erişilebilir ve yüksek kaliteli arayüz sistemini kurmak.
> **Ön Koşul:** `faz-1.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] KOMŞU marka kimliğine uygun renk token'larının (sıcak toprak/yeşil tonları, yüksek kontrast) ve tipografi ölçeğinin tanımlanması
- [ ] `shadcn/ui` temel bileşenlerinin (`Button`, `Card`, `Dialog`, `Sheet`, `Input`, `Badge`, `Skeleton`, `Toast`) özelleştirilmesi
- [ ] Mobil-öncelikli (Mobile-First) responsive navigasyon: masaüstü üst menü + mobil alt gezinme çubuğu (Bottom Navigation)
- [ ] Karanlık/Aydınlık (Dark/Light) tema desteği ve WCAG 2.1 AA erişilebilirlik (focus ring, `aria-label`, kontrast >= 4.5:1) kontrolü
- [ ] Tüm liste ve detay görünümleri için tutarlı `Loading Skeleton`, `Empty State` ve `Error Boundary` bileşenlerinin hazırlanması

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Kullanıcı metinlerini render eden ortak bileşenlerde güvenli metin kaçışı (escaping) uygulandı
- [ ] **Performans ve Hız:** İkonlar (`lucide-react` `0.469.x`) tree-shaking uyumlu import edildi; gereksiz `"use client"` kullanılmadı
- [ ] **Kullanıcı Deneyimi (UX):** Mobil dokunma alanları en az `44x44px`; tüm modallar ve menüler klavye ile kontrol edilebiliyor
- [ ] **Front-End Tasarım Kalitesi:** Rastgele hex/piksel değerleri yerine yalnızca tasarım sistemi token'ları ve `150-250ms` mikro-etkileşimler kullanıldı

## Tamamlanma Kriteri (Definition of Done)
- [ ] Tüm çekirdek bileşenler hem mobil hem masaüstü ve Dark/Light temada test edilip GitHub PR ile birleştirildi.
