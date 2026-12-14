# Faz 7: Ödünç Alma / Paylaşım Talebi ve Takvim Yönetimi

> **Amaç:** Eşya ödünç alma taleplerini, tarih çakışmalarını ve teslim/iade doğrulamasını güvenilir bir durum makinesiyle yönetmek.
> **Ön Koşul:** `faz-6.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] Paylaşım durum makinesinin (State Machine) kurulması: `PENDING` -> `APPROVED` / `REJECTED` -> `HANDED_OVER` -> `RETURNED` / `CANCELLED`
- [ ] Tarih aralığı çakışma kontrolü ve görsel müsaitlik takvimi bileşeninin geliştirilmesi
- [ ] Ödünç talebi gönderme, onaylama, reddetme ve iptal etme Server Action'larının Zod ile doğrulanması
- [ ] Teslim alma ve iade etme anında karşılıklı onay (tek kullanımlık 6 haneli teslim kodu) mekanizmasının eklenmesi

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Durum geçişlerinde hem talep eden hem eşya sahibi yetkisi sunucu tarafında (IDOR koruması) doğrulanıyor
- [ ] **Performans ve Hız:** Talep aksiyonlarında Optimistic UI ve hedefli `revalidatePath` ile anlık güncelleme sağlanıyor
- [ ] **Kullanıcı Deneyimi (UX):** Talep durumunun hangi aşamada olduğu adım çubuğu (timeline) üzerinde netçe görülüyor
- [ ] **Front-End Tasarım Kalitesi:** Takvim seçim aralıkları, durum rozetleri ve onay diyalogları yüksek okunabilirlikte tasarlandı

## Tamamlanma Kriteri (Definition of Done)
- [ ] Talep oluşturmadan iadeye kadar tüm durum geçişleri ve çakışma kontrolleri test edilip GitHub PR ile birleştirildi.
