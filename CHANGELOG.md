# Değişiklikler

## 0.7.0

- Yeni iz: bir sitedeki "Made by X", "X tarafından yapıldı" veya telif adı, taranan diğer sitenin adıysa bağ kuruluyor.
- Yeni iz: aynı Cloudflare ad sunucusu çifti. Ölçümde ilgili 39 çiftin 28'inde, ilgisiz 1339 çiftin hiçbirinde görüldü.
- `--history` bağlantı koparsa yeniden deniyor. Bakılamayan her site için neden yazıyor.
- Çok eski arşiv kopyaları alan adının önceki sahibine ait olabileceği için artık kullanılmıyor.
- İçeriği JavaScript ile yüklenen sayfalarda uyarı çıkıyor.
- Sayfa okuma baştan yazıldı: çok büyük veya kötü niyetli bir sayfa artık programı kilitleyemiyor.
- Uzak sunuculara bağlanırken Node.js'in kısa süre sınırına takılma ihtimali azaltıldı.

## 0.6.0

- Windows programı: `VeilTrace.exe` indirilip çift tıklanarak çalışıyor. Kurulum, Node.js veya komut gerekmiyor.
- `veiltrace --app` aynı küçük pencereyi macOS ve Linux'ta da açıyor.
- Program yalnızca bu bilgisayardan erişilebilen gizli bir adres kullanıyor; başka web sayfaları tarama başlatamıyor.

## 0.5.0

- Yeni iz: sayfadaki işletici bilgisi (iletişim adresi, başka alan adındaki politika, sosyal hesap, telif sahibi). Küçük kurumlarda bulunan bağ oranı %31'den %78'e çıktı.
- Yeni destekleyici iz: diğer sitenin ad veya posta sunucusunu kullanma.
- `--history` site başına tek istek gönderiyor, bir yıl öncesine en yakın kopyayı okuyor ve kopyanın tarihini raporda gösteriyor.
- Arşiv bağlantıyı reddeder veya hiç yanıt vermezse kalan siteler beklemeden, uyarıyla atlanıyor.
- Canlı sayfası okunamayan sitede arşiv izlerinin "silinmiş" sayılamayacağı uyarısı eklendi.
- Ölçüm 162 siteye genişledi; kurallar dondurulduktan sonra taranan ayrı bir sınama kümesi ve iz temizleme benzetimi eklendi.
- `DomainSignals` alanına `siteIdentity` ve `infraHosts`, `DomainDna` alanına `archivedAt` eklendi.

## 0.4.1

Gerçek sitelerde yapılan ilk ölçümün düzeltmeleri.

- Sertifika sağlayıcısı token'ları (GlobalSign ve benzeri) artık destekleyici iz. CDN'ler aynı token'ı farklı müşterilerine koyabiliyor.
- Bir sitenin DMARC veya `security.txt` adresi taranan diğer sitedeyse bağ kuruluyor.
- Wayback istekleri sırayla gidiyor. Arşiv reddetmeyi sürdürürse kalan siteler beklemeden, uyarıyla atlanıyor.
- Yaygın servis listeleri genişledi (YouTube, AMP, Help Scout, Tipalti ve diğerleri).
- Sahibi bilinen 82 siteyle ölçüm eklendi: `npm run benchmark`.

## 0.4.0

### Güvenlik
- Taranan siteden gelen metin artık raporda kod olarak çalışamıyor. Rapor ayrıca katı bir Content-Security-Policy taşıyor.
- İstekler ve yönlendirmeler özel ağ adreslerine gidemiyor; yanıt boyutu sınırlı.
- Terminal kontrol karakterleri izlerden temizleniyor.

### Düzeltmeler
- npm ile kurulan `veiltrace` komutu Linux ve macOS'ta çalışıyor.
- Bot koruması ve hata sayfaları site içeriği sayılmıyor. Yeni sonuç: `YETERSIZ_VERI`.
- Bir sitede silinmiş, diğerinde canlı olan iz eşleşiyor.
- İki siteyi birden listeleyen sertifika eşleşiyor.
- IDF, sahiplik izlerinin puanını düşürmüyor.
- Standart Clarity kodu, `<meta>` doğrulama token'ları ve `v=verifydomain MS=` kaydı okunuyor.
- Başka siteye yönlenen alan adı, hedefin izlerini üstlenmiyor.

### Değişenler
- Destekleyici izler tek başına küme oluşturamıyor.
- Yaygın API, DMARC, SPF ve HTTP başlıkları listesi genişledi.
- Toplu tarama aynı anda en fazla 6 alan adı işliyor (`--concurrency`).
- HTML raporu baştan tasarlandı.
- Bilinmeyen seçenek artık hata veriyor.

### Kütüphaneyi kullananlar için
- `DomainDna` alanına `status` ve `warnings`, `PairReport` alanına `capped`, `ClusteringResult` alanına `inconclusiveDomains` eklendi.
- `fetchWaybackDeletedTraces` artık `{ traces, warning }` döndürüyor.
