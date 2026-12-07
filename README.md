
# B. PROJE TANITIMI VE ÇÖZÜM YAKLAŞIMI

## 1. Proje Hakkında

KOMŞU, insanların yakın çevrelerinde bulunan kullanılabilir eşyaları birbirleriyle paylaşmasını sağlayan yapay zekâ destekli bir platformdur. Projenin temel amacı, kullanılmayan eşyaların ihtiyaç sahiplerine ulaştırılmasını sağlamak, gereksiz tüketimi azaltmak ve komşuluk dayanışmasını dijital ortama taşımaktır.

Günümüzde birçok insan evinde, yurdunda veya iş yerinde nadiren kullandığı eşyalara sahiptir. Aynı çevrede yaşayan başka insanlar ise bu eşyalara yalnızca kısa süreliğine ihtiyaç duyabilmektedir. Ancak insanların birbirlerinin hangi eşyalara sahip olduğunu bilmemesi, bu paylaşımın gerçekleşmesini zorlaştırmaktadır. KOMŞU, bu iki tarafı ortak bir platformda buluşturarak eşya paylaşımını kolaylaştırmayı hedeflemektedir.

## 2. Problem Tanımı

Projenin çözmeyi hedeflediği temel problem, kullanılabilir durumdaki eşyaların ihtiyaç duyabilecek kişilerden habersiz şekilde atıl kalmasıdır.

Bu problem sonucunda:
- Kullanılmayan eşyalar uzun süre değerlendirilmeden beklemektedir.
- Kısa süreli ihtiyaçlar için yeni ürün satın alınmaktadır.
- Gereksiz harcamalar ve tüketim artmaktadır.
- Yakın çevredeki paylaşım ve dayanışma fırsatları değerlendirilememektedir.
- Eşya ödünç alma ve iade süreçlerini düzenli şekilde takip etmek zorlaşmaktadır.

KOMŞU, bu sorunlara dijital ve yapay zekâ destekli bir paylaşım sistemiyle çözüm sunmayı amaçlamaktadır.

## 3. Çözüm Mimarisi

KOMŞU, kullanıcıların eşya ilanı oluşturabildiği, çevrelerindeki ilanları görüntüleyebildiği ve ihtiyaç duydukları eşyalar için ödünç alma talebi gönderebildiği bir platform olarak tasarlanmıştır.

Platformun çalışma mantığı şu şekildedir:

1. Kullanıcı sisteme kayıt olur ve paylaşmak istediği eşyanın fotoğrafını yükler.
2. Yapay zekâ, yüklenen fotoğrafı analiz ederek eşyanın türünü ve kategorisini tahmin eder.
3. Sistem, kullanıcıya eşya adı, kategori ve açıklama önerileri sunar.
4. Kullanıcı bilgileri kontrol ederek ilanını yayımlar.
5. Diğer kullanıcılar yakın çevrelerindeki eşya ilanlarını görüntüler veya ihtiyaçlarını arama alanına yazar.
6. Yapay zekâ destekli eşleştirme sistemi, ihtiyaç açıklaması ile mevcut ilanları karşılaştırarak uygun sonuçları önerir.
7. İhtiyaç sahibi kullanıcı, eşya sahibine ödünç alma talebi gönderir.
8. Eşya sahibi talebi kabul veya reddeder.
9. Kabul edilen taleplerin teslim ve iade tarihleri platform üzerinden takip edilir.

### Kullanılacak Teknolojiler

- **Python:** Backend ve yapay zekâ işlemleri.
- **FastAPI:** Uygulama sunucusu ve API geliştirme.
- **React:** Web kullanıcı arayüzü.
- **TypeScript:** Daha düzenli ve güvenilir arayüz geliştirme.
- **PostgreSQL:** Kullanıcı, ilan ve ödünç alma bilgilerinin saklanması.
- **Yapay Zekâ ve Görüntü İşleme:** Fotoğraftan eşya tanıma ve kategori önerme.
- **Metin Benzerliği:** Kullanıcı ihtiyaçları ile eşya ilanlarını eşleştirme.

### Sistem Mimarisi

Kullanıcı arayüzü üzerinden alınan bilgiler uygulama sunucusuna iletilir. Sunucu, gerekli verileri veritabanında saklar ve yapay zekâ bileşenlerinden gelen sonuçları kullanıcıya sunar. Böylece ilan oluşturma, eşya arama ve ödünç alma süreçleri tek bir sistem üzerinden yönetilir.

## 4. Hedef Kitle

KOMŞU'nun hedef kitlesi, yakın çevresindeki insanlarla eşya paylaşmak veya ihtiyaç duyduğu eşyalara ödünç olarak ulaşmak isteyen bireylerdir.

Öncelikli hedef kullanıcı grupları:

- Üniversite öğrencileri ve KYK yurtlarında kalan öğrenciler.
- Aynı mahallede veya apartmanda yaşayan insanlar.
- Kullanmadığı eşyaları değerlendirmek isteyen bireyler.
- Kısa süreliğine bir eşyaya ihtiyaç duyan kişiler.
- Gereksiz alışveriş yapmak yerine paylaşımı tercih eden kullanıcılar.

Projenin ilk aşamada üniversite kampüsleri ve öğrenci yurtları gibi paylaşım ihtiyacının yoğun olabileceği alanlarda kullanılması hedeflenmektedir.

## 5. Beklenen Kazanımlar

KOMŞU projesinin hayata geçirilmesiyle aşağıdaki kazanımların elde edilmesi hedeflenmektedir:

**Kullanıcılar açısından:**
- İhtiyaç duyulan eşyalara yakın çevreden kolayca ulaşılması.
- Kullanılmayan eşyaların değerlendirilmesi.
- Gereksiz satın alma ihtiyacının azaltılması.
- Ödünç alma ve iade süreçlerinin düzenli takip edilmesi.

**Toplumsal açıdan:**
- Komşuluk ve dayanışma kültürünün güçlendirilmesi.
- İnsanlar arasında paylaşım alışkanlığının yaygınlaştırılması.
- Yerel topluluklar arasında iletişimin desteklenmesi.

**Çevresel açıdan:**
- Eşyaların kullanım ömrünün uzatılması.
- Gereksiz tüketimin azaltılmasına katkı sağlanması.
- Yeniden kullanım alışkanlığının teşvik edilmesi.

**Teknolojik açıdan:**
- Yapay zekâ ile fotoğraftan eşya tanıma teknolojisinin uygulanması.
- Akıllı eşleştirme sistemiyle kullanıcı deneyiminin geliştirilmesi.
- Yapay zekânın günlük hayattaki gerçek bir probleme çözüm olarak kullanılması.

## 6. Projenin Genel Değerlendirmesi

KOMŞU, yalnızca bir eşya paylaşım uygulaması değil, aynı zamanda toplumsal dayanışmayı ve kaynakların verimli kullanılmasını destekleyen bir teknoloji projesidir. Yapay zekâ destekli fotoğraf tanıma ve akıllı eşleştirme özellikleri sayesinde kullanıcıların eşya paylaşım sürecini kolaylaştırmayı hedeflemektedir.

Proje tamamlandığında kullanıcıların ihtiyaç duydukları eşyalara yakın çevrelerinden ulaşabildiği, kullanılmayan eşyaların yeniden değerlendirildiği ve paylaşım kültürünün dijital ortamda desteklendiği işlevsel bir platform ortaya çıkarılması amaçlanmaktadır.
