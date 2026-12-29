<p align="center"><img src="docs/logo.svg" width="420" alt="VeilTrace"></p>

<p align="center">Farklı görünen siteleri aynı işleticiye bağlayan açık izleri bulur.</p>

<p align="center">
  <a href="https://github.com/ustaz34/veiltrace/actions/workflows/ci.yml"><img src="https://github.com/ustaz34/veiltrace/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/lisans-MIT-3a3dbd" alt="MIT lisansı"></a>
  <a href="README.en.md">English</a>
</p>

CDN'ler ve gizlenen WHOIS kayıtları bir sitenin sahibini saklar. Ama aynı kişi birden çok site kurduğunda çoğu zaman aynı analitik hesabını, aynı DMARC adresini, aynı sertifikayı veya aynı depolama kovasını kullanır. VeilTrace bu ortak izleri toplar, puanlar ve siteleri kümeler.

- Çalışma zamanı bağımlılığı, API anahtarı ve veritabanı yok. Node.js 20 veya üstü yeterli.
- Her puanın dayandığı iz raporda görünür.
- Okunamayan sayfa "bağ yok" diye geçmez, "yetersiz veri" olarak ayrılır.
- Yapay zekâ araçları için MCP sunucusu olarak da çalışır.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/report-dark.png">
  <img src="docs/report-light.png" alt="VeilTrace raporu: sütunlarda alan adları, satırlarda ortak izler">
</picture>

## Kurulum

```bash
git clone https://github.com/ustaz34/veiltrace.git
cd veiltrace
npm install
npm run build
npm link        # veiltrace komutunu kurar
```

Ağa çıkmadan denemek için `npm run demo:html` çalıştırın ve oluşan `veiltrace-report.html` dosyasını açın.

## Kullanım

```bash
# Siteleri karşılaştır
veiltrace site1.com site2.com site3.com

# Listeyi tara, HTML raporu yaz
veiltrace --file liste.txt --html rapor.html

# Silinmiş izleri Wayback Machine'de ara
veiltrace site1.com site2.com --history

# Başka programlar için JSON
veiltrace site1.com site2.com --json > sonuc.json
```

| Seçenek | İşi |
| --- | --- |
| `--file <yol>` | Alan adlarını dosyadan okur, satır başına bir tane |
| `--html <yol>` | Tek dosyalık, çevrimdışı rapor yazar |
| `--json` | Sonucu JSON olarak yazdırır |
| `--history` | Son 12 ayın en eski Wayback kopyasındaki silinmiş izleri arar |
| `--idf` | Listede yaygın olan destekleyici izlerin puanını düşürür |
| `--threshold <0-100>` | Kümeleme eşiği, varsayılan 30 |
| `--concurrency <N>` | Aynı anda taranan alan adı, varsayılan 6 |
| `--max-bundles <N>` | Alan adı başına okunan JS paketi, varsayılan 3 |
| `--no-bundles`, `--no-silent` | JS paketlerini ya da favicon, security.txt ve sertifikayı atlar |

## Puanlama

İzler iki türe ayrılır. **Sahiplik izi** tek bir hesaba veya işleticiye işaret eder. **Destekleyici iz** birbirinden bağımsız sitelerde de aynı olabilir; tek başına en fazla 29 puan getirir ve küme oluşturamaz.

| İz | Puan | Tür |
| --- | ---: | --- |
| Doğrulama token'ı (DNS TXT ve `<meta>`) | 50 | Sahiplik; sertifika sağlayıcısı token'ı destekleyici |
| Taranan başka bir siteye yönlendirme | 45 | Sahiplik |
| Analitik ve SaaS kimliği (GTM, GA4, PostHog, Sentry, Clarity, Stripe ve benzeri) | 45 | Sahiplik |
| DMARC rapor adresi | 40 | Sahiplik |
| HTTP raporlama ucu | 40 | Sahiplik |
| Silinmiş iz (`--history`) | 40 | İzin türüne göre |
| JS paketinde depolama kovası, staging veya iç adres | 35 | Sahiplik |
| JS paketinde diğer API adresleri | 35 | Destekleyici |
| `security.txt` kaydı | 35 | Sahiplik |
| Ortak TLS sertifikası | 30 | Sahiplik |
| CSP'de izin verilen adres | 25 | Destekleyici |
| Favicon özeti | 20 | Destekleyici |
| SPF include kaydı | 15 | Destekleyici |
| Özel HTTP başlığı | 10 | Destekleyici |

Aynı türden her ek ortak değer 5 puan ekler, en fazla 15. Toplam 100'de durur. 70 ve üstü "güçlü bağ", 30-69 "olası bağ" sayılır.

## Ne kadar isabetli?

29 Aralık 2026'da, sahibi kamuca bilinen 82 site tarandı. "Bağ" eşiği 30 puan.

| Küme | Çift | Doğru bağ | Yanlış bağ | Kaçan bağ | Kesinlik | Duyarlılık |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ayar (47 site, kurallar bunlara bakılarak düzeltildi) | 1081 | 45 | 2 | 5 | 0,96 | 0,90 |
| Sınama (35 site, kurallar değişmeden önce hiç taranmadı) | 595 | 17 | 0 | 7 | 1,00 | 0,71 |
| İki kümenin siteleri arasında | 1645 | 0 | 0 | 0 | | |

- Yanlış iki bağ, aynı yıl farklı şirketlere satılan sitelerde kalan eski ortak DMARC adresinden geliyor.
- Kaçan bağların çoğunda ortak iz gerçekten yok. Örneğin python.org ve pypi.org ayrı hesaplar kullanıyor.
- Siteler büyük ve bilinen kurumlara ait. Küçük siteler ve izini bilerek saklayanlar için sonuç farklı olabilir.

Site listesi `benchmark/groups.json` içinde. Ölçümü `npm run benchmark` ile tekrarlayabilirsiniz.

## Sınırlar

- **Puan olasılık değildir.** Ağırlıklar elle belirlendi; yukarıdaki ölçüm yalnızca 30 puan eşiğini sınar.
- **İz, eski sahibi gösterebilir.** Satılan bir sitede önceki sahibin kayıtları uzun süre kalabilir.
- **Ortak iz her zaman ortak sahip demek değildir.** Aynı ajansın müşterileri ve aynı site kurma platformunu kullananlar da aynı kimlikleri taşıyabilir.
- **Tarama görünmez değildir.** VeilTrace hedef sitelere normal HTTP, DNS ve TLS istekleri gönderir. IP adresiniz ve `VeilTrace` kullanıcı aracısı karşı tarafın kayıtlarına düşer.
- Bot korumasını aşmaz. Engellenen siteden yalnızca DNS, sertifika ve varsa `security.txt` izleri gelir.
- Wayback Machine çok istek gönderen adresleri reddeder. Bu durumda `--history` raporda uyarı verir ve kalan siteleri atlar.
- JavaScript çalıştırmaz; sonradan yüklenen kodu görmez.

Marka koruma, dolandırıcılık araştırması ve güvenlik çalışmaları için yapıldı. Sonucu başka kaynakla doğrulamadan kimseyi suçlamak veya özel kişileri takip etmek için kullanmayın.

## MCP

```json
{
  "mcpServers": {
    "veiltrace": {
      "command": "node",
      "args": ["/tam/yol/veiltrace/dist/cli.js", "--mcp"]
    }
  }
}
```

`veiltrace_compare_domains` 2-50 alan adını karşılaştırır, `veiltrace_analyze_domain` tek bir alan adının izlerini döndürür.

## Kütüphane olarak

```ts
import { analyzeDomains, buildClusters, compareCorpus } from "veiltrace";

const profiles = await analyzeDomains(["site1.com", "site2.com"]);
const reports = compareCorpus(profiles);
const { clusters } = buildClusters(profiles, reports);
```

## Katkı

[CONTRIBUTING.md](CONTRIBUTING.md) dosyasına bakın. En değerli katkı, yanlış eşleşme veren gerçek örnekler. Güvenlik açıkları için [SECURITY.md](SECURITY.md).

MIT lisanslıdır.
