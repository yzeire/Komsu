## Özet
- **İlgili Faz:** `faz-X.md`
- **Değişiklik Türü:** `feat` / `fix` / `chore` / `docs` / `refactor` / `test`
- **Açıklama:**

## 4 Temel Mühendislik İlkesi Kontrol Listesi
- [ ] **Güvenlik:** Girdiler sunucu tarafında Zod ile doğrulandı, gizli anahtarlar sızdırılmadı ve RLS/yetki kontrolleri korundu.
- [ ] **Performans ve Hız:** Varsayılan olarak Server Components kullanıldı, gereksiz `"use client"` veya ağır paket eklenmedi.
- [ ] **Kullanıcı Deneyimi (UX):** Loading/Empty/Error durumları, Türkçe bildirimler ve WCAG 2.1 AA klavye erişilebilirliği kontrol edildi.
- [ ] **Front-End Tasarım Kalitesi:** Yalnızca tasarım sistemi token'ları kullanıldı; mobil/masaüstü ve Dark/Light uyumu doğrulandı.

## Kalite Kapıları
- [ ] `npm run lint` hatasız geçti
- [ ] `npm run typecheck` hatasız geçti
- [ ] `npm run build` başarıyla tamamlandı
