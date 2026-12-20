# KOMŞU — Pilot Mahalle / Kampüs Test Planı ve `v1.1` İyileştirme Backlog'u

> **Sürüm:** `v1.0.0` Pilot Lansmanı  
> **Hedef Pilot Alanları:** Üniversite kampüsleri / KYK öğrenci yurtları ve seçili pilot mahalle toplulukları (50–150 ilk kullanıcı).

---

## 1. Pilot Test Kapsamı ve Başarı Kriterleri (KPI)

| Metrik | Hedef | Ölçüm Yöntemi |
| :--- | :--- | :--- |
| **Onboarding Tamamlama Oranı** | >= %80 | Kayıt -> `/onboarding` tamamlama dönüşümü |
| **İlk Eşya Paylaşımı Süresi** | < 90 saniye | `/ilan/ekle` 3 adımlı AI sihirbazı süresi |
| **Core Web Vitals (Canlı)** | LCP < 2.5s, CLS < 0.1, INP < 200ms | Vercel Speed Insights gerçek kullanıcı metrikleri |
| **Hata Oranı (5xx / Unhandled)** | < %0.5 | Sentry production hata izleme |
| **Pilot Kullanıcı Memnuniyeti** | >= 4.2 / 5.0 | Uygulama içi `Geri Bildirim` butonu puan ortalaması |

---

## 2. Pilot Kullanıcı Doğrulama Senaryoları

Her pilot katılımcıdan aşağıdaki temel yolculuğu deneyimlemesi ve ekranın sağ altındaki **Geri Bildirim** butonu (`POST /api/feedback`) üzerinden görüş bildirmesi istenir:

1. **Kayıt & Gizlilik Korumalı Onboarding:**
   - `/kayit` sayfasında KVKK açık rıza onayı ile hesap açma.
   - `/onboarding` adımında açık adres girmeden ~500m mahalle yarıçapı seçimi.
2. **Yapay Zekâ Destekli İlk Eşya Paylaşımı:**
   - `/ilan/ekle` üzerinden bir eşya fotoğrafı yükleme, Gemini AI önerisini inceleme ve 3 adımda yayınlama.
3. **Mahalle Keşfi & Hibrit Arama:**
   - `/kesfet` üzerinde yarıçap filtresi (`500m` – `5km`), harita görünümü ve doğal dil arama testi.
4. **Ödünç Talebi, Mesajlaşma, Teslim Kodu & Puanlama:**
   - Takvimden müsait tarih seçip talep gönderme -> onay -> `/mesajlar` üzerinden iletişim -> 6 haneli teslim/iade kodu -> karşılıklı değerlendirme.
5. **PWA Mobil Deneyimi:**
   - Mobil tarayıcıda "Ana Ekrana Ekle" (Add to Home Screen) kurulumu ve alt gezinme çubuğu (Bottom Navigation) tek elle kullanım testi.

---

## 3. `v1.1` İyileştirme Backlog'u (Önceliklendirilmiş)

Pilot geri bildirimleri ve Faz 10–12 teknik gözlemleri doğrultusunda açılan `v1.1` geliştirme listesi:

| Öncelik | ID | Başlık | Kategori | Açıklama |
| :---: | :--- | :--- | :--- | :--- |
| **P0** | `KOMSU-101` | **`zod@4.x` Major Yükseltmesi** | Güvenlik / Teknik Borç | `SECURITY_AUDIT.md` içinde belgelenen `zod@3.24` (`GHSA-mrhx-c7xc-m3w5`) uyarısının kırıcı şema geçişi ile tamamen kapatılması. |
| **P1** | `KOMSU-102` | **Web Push (VAPID) Anlık Bildirimleri** | UX / PWA | PWA kurulu mobil cihazlarda yeni ödünç talebi ve mesajlar için tarayıcı push bildirimleri. |
| **P1** | `KOMSU-103` | **Geri Bildirimlerin Veritabanında Kalıcı Saklanması & Admin Özeti** | Operasyon | `POST /api/feedback` kayıtlarının Supabase `pilot_feedback` tablosuna yazılması ve `/moderasyon` altında özetlenmesi. |
| **P1** | `KOMSU-104` | **Akıllı Teslim Noktası Önerileri (Kamusal Buluşma Noktaları)** | Güvenlik / UX | Kütüphane, kampüs kafeteryası veya mahalle muhtarlığı gibi güvenli kamusal teslim noktalarının haritada önerilmesi. |
| **P2** | `KOMSU-105` | **Çoklu Mahalle / Kampüs Topluluk Grupları** | Büyüme | Kullanıcıların hem yurt/kampüs hem de ikamet mahallesini ayrı topluluk sekmesi olarak takip edebilmesi. |
| **P2** | `KOMSU-106` | **Eşya İade Hatırlatma Takvim Entegrasyonu (`.ics`)** | UX | Onaylanan ödünç talepleri için tek tıkla Google/Apple Takvim'e ekleme (`.ics` indir). |
| **P3** | `KOMSU-107` | **Çoklu Dil Desteği (`tr` / `en`)** | Erişilebilirlik | Uluslararası üniversite öğrencileri için İngilizce arayüz desteği. |
