# Faz 10: Değerlendirme, Raporlama, Moderasyon ve Güvenlik Denetimi

> **Amaç:** Topluluk güvenini korumak, kötüye kullanımı önlemek ve canlıya çıkış öncesi kapsamlı güvenlik denetimini tamamlamak.
> **Ön Koşul:** `faz-8.md` ve `faz-9.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] İade sonrası iki taraflı puanlama (1-5 yıldız) ve kısa değerlendirme yorumu sisteminin geliştirilmesi
- [ ] Uygunsuz ilan, kullanıcı veya mesaj için raporlama/şikayet akışı ve temel moderasyon paneli
- [ ] Google Gemini API ile ilan başlık/açıklamaları ve görselleri için otomatik uygunsuz/yasaklı ürün kontrolü
- [ ] Kapsamlı güvenlik denetimi: OWASP Top 10 kontrol listesi, RLS bypass testleri, IDOR ve rate-limit doğrulamaları

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Yalnızca gerçekten tamamlanmış (`RETURNED`) paylaşımların tarafları birbirine puan verebiliyor; tüm OWASP kontrolleri geçti
- [ ] **Performans ve Hız:** Kullanıcı ortalama puanı ve yorum sayısı sorgu yükü oluşturmaması için denormalize/önbellekli tutuluyor
- [ ] **Kullanıcı Deneyimi (UX):** Puanlama ekranı iade tamamlandığında nazik ve hızlı (3 saniyede tamamlanabilir) bir modal olarak açılıyor
- [ ] **Front-End Tasarım Kalitesi:** Yıldız derecelendirme, güven rozetleri ve raporlama modalları tasarım sistemiyle tam uyumlu

## Tamamlanma Kriteri (Definition of Done)
- [ ] Puanlama, AI moderasyon ve güvenlik denetim testleri tamamlanıp GitHub PR ile birleştirildi.
