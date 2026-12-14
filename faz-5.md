# Faz 5: Eşya Ekleme Akışı ve Yapay Zekâ Destekli Görsel Tanıma

> **Amaç:** Komşuların bir fotoğraf çekerek saniyeler içinde yapay zekâ yardımıyla eşya ilanı oluşturabilmesini sağlamak.
> **Ön Koşul:** `faz-3.md` ve `faz-4.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] İstemci tarafında fotoğraf sıkıştırma (WebP dönüşümü, boyut sınırı) ve Supabase Storage'a güvenli yükleme (MIME/boyut doğrulaması)
- [ ] Google Gemini API (`@google/genai` `0.3.x`) Vision entegrasyonu: fotoğraftan otomatik başlık, kategori, açıklama, durum tahmini ve etiket üretilmesi
- [ ] 3 adımlı sade eşya ekleme formu (1. Fotoğraf & AI Önerisi -> 2. Paylaşım Koşulları -> 3. Yaklaşık Konum & Yayınla)
- [ ] Eşya metin ve etiketlerinden Gemini embedding üretilip `pgvector` sütununa kaydedilmesi
- [ ] Eşya düzenleme, geçici olarak "Paylaşıma Kapalı" yapma ve silme işlemlerinin tamamlanması

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Dosya yüklemede MIME/boyut sunucu tarafında doğrulandı; AI uç noktasında kullanıcı bazlı rate limit aktif
- [ ] **Performans ve Hız:** Görseller yüklenmeden önce WebP olarak optimize ediliyor; AI analizi sırasında akıcı ilerleme durumu gösteriliyor
- [ ] **Kullanıcı Deneyimi (UX):** AI önerileri tek tıkla düzenlenebilir veya kabul edilebilir yapıda; form taslağı kaybolmuyor
- [ ] **Front-End Tasarım Kalitesi:** Sürükle-bırak fotoğraf alanı, görsel önizleme kartları ve adım göstergesi (stepper) modern ve net

## Tamamlanma Kriteri (Definition of Done)
- [ ] Fotoğraf yükleyip AI önerisiyle eşya yayınlama ve düzenleme akışı test edilip GitHub PR ile birleştirildi.
