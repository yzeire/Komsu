# Faz 8: Gerçek Zamanlı Mesajlaşma ve Bildirim Sistemi

> **Amaç:** Eşya sahibi ile ödünç alan komşunun güvenli, hızlı ve gerçek zamanlı iletişim kurmasını sağlamak.
> **Ön Koşul:** `faz-7.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] Supabase Realtime ile ödünç talebine bağlı 1-1 sohbet odalarının oluşturulması
- [ ] Mesaj içeriklerinde XSS temizliği, spam/hız sınırı koruması ve yalnızca ilgili talep taraflarının okuyabilmesi (RLS)
- [ ] Mesaj okundu bilgisi, yazıyor göstergesi ve tek tıkla hızlı yanıt şablonları ("Yarın 18:00 uygun mu?", "Teslim aldım")
- [ ] Uygulama içi bildirim merkezi (okunmamış sayacı) ve kritik olaylar için e-posta bildirimleri (yeni talep, onay, iade hatırlatması)

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Yetkisiz kullanıcıların başkasının sohbet kanalına abone olması RLS ile engellendi; mesaj hız sınırı aktif
- [ ] **Performans ve Hız:** Eski mesajlar sayfalı (paginated) yükleniyor; Realtime abonelikleri bileşen kapandığında temizleniyor (cleanup)
- [ ] **Kullanıcı Deneyimi (UX):** Hazır yanıt çipleri ve klavye (`Enter` gönder, `Shift+Enter` alt satır) kısayolları sorunsuz çalışıyor
- [ ] **Front-End Tasarım Kalitesi:** Sohbet balonları, zaman damgaları ve bildirim çekmecesi mobil ve masaüstünde kusursuz hizalı

## Tamamlanma Kriteri (Definition of Done)
- [ ] Gerçek zamanlı mesajlaşma ve bildirim akışları iki farklı kullanıcı oturumuyla doğrulanıp GitHub PR ile birleştirildi.
