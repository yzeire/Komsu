# Faz 3: Kimlik Doğrulama, Profil ve Komşuluk Güven Sistemi

> **Amaç:** Kullanıcıların güvenle kayıt olmasını, mahallelerini gizlilik korumalı tanımlamasını ve komşu güven profilini oluşturmasını sağlamak.
> **Ön Koşul:** `faz-2.md` tamamlanmış olmalıdır.

## Yapılacaklar (TODO)
- [ ] Supabase Auth ile e-posta/şifre ve Google OAuth giriş/kayıt akışlarının kurulması
- [ ] E-posta doğrulama ve 2 adımlı hızlı profil tamamlama sihirbazının (Onboarding) geliştirilmesi
- [ ] Tam ev adresi yerine yalnızca mahalle/semt ve yaklaşık koordinat (~500m bulanıklaştırma) saklama mantığının yazılması
- [ ] Kullanıcı profil sayfası: paylaşılan eşyalar, ödünç geçmişi ve güven rozetleri ("Doğrulanmış Komşu", "Hızlı Yanıt")
- [ ] KVKK aydınlatma metni, açık rıza onayları ve hesap silme/veri dışa aktarma akışının eklenmesi

## 4 Temel İlke Kontrolü
- [ ] **Güvenlik:** Kesin ev koordinatları asla istemciye sızdırılmıyor; oturum çerezleri `HttpOnly` ve `Secure`
- [ ] **Performans ve Hız:** Oturum kontrolü middleware ve Server Components üzerinden ekstra istemci isteği olmadan çalışıyor
- [ ] **Kullanıcı Deneyimi (UX):** Kayıt/giriş formlarında anlık alan doğrulaması, şifre göster/gizle ve anlaşılır hata mesajları mevcut
- [ ] **Front-End Tasarım Kalitesi:** Güven veren komşu profil kartları ve rozet bileşenleri tutarlı tipografiyle tasarlandı

## Tamamlanma Kriteri (Definition of Done)
- [ ] Kayıt, giriş, çıkış ve profil güncelleme akışları uçtan uca doğrulandı ve GitHub PR ile birleştirildi.
