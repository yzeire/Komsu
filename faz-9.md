# Faz 9: Yapay Zekâ Akıllı Eşleştirme, İhtiyaç İlanları ve Öneri Motoru

> **Amaç:** Henüz listelenmemiş veya gözden kaçan eşyalar için ihtiyaç sahiplerini yakın komşularla yapay zekâ aracılığıyla buluşturmak.
> **Ön Koşul:** `faz-6.md` ve `faz-8.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] Kullanıcıların "İhtiyacım Var" (`NeedRequest`) ilanı açabilmesi ("Bu hafta sonu matkap lazım")
- [ ] Yeni açılan ihtiyaç ilanını yakındaki mevcut eşyalarla `pgvector` üzerinden semantik eşleştirip ilgili komşulara bildirim önerisi sunulması
- [ ] Ana sayfada kullanıcının konumuna ve geçmiş ilgilerine göre "Yakınında İşine Yarayabilecekler" öneri şeridinin oluşturulması
- [ ] Sürdürülebilirlik etki sayacı: kullanıcının ve mahallenin toplam paylaşım sayısı ile tahmini önlenen tüketim/CO2 tasarrufu kartı

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** AI eşleştirme sorguları kullanıcı mahalle yarıçapı dışındaki gizli verileri sızdırmıyor; bildirim spam sınırı mevcut
- [ ] **Performans ve Hız:** Öneri ve etki sayacı sorguları önbellekleme (`unstable_cache` / ISR) ile milisaniyeler içinde yanıt veriyor
- [ ] **Kullanıcı Deneyimi (UX):** İhtiyaç ilanına tek tıkla "Bende Var, Paylaşabilirim" yanıtı verilebiliyor
- [ ] **Front-End Tasarım Kalitesi:** Mahalle dayanışma/sürdürülebilirlik etki kartları motive edici ve modern veri görselleştirmesine sahip

## Tamamlanma Kriteri (Definition of Done)
- [ ] İhtiyaç ilanı açma ve AI semantik eşleştirme akışı doğrulanıp GitHub PR ile birleştirildi.
