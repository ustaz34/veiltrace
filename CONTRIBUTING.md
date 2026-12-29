# Katkı

```bash
npm install
npm run typecheck
npm test
```

**Yanlış eşleşme bildirirken** iki alan adını, puanı ve puanı oluşturan izi yazın. Bağımsız sitelerde görülen ortak bir servis genellikle `src/constants.ts` içindeki listelerden birine eklenerek çözülür.

**Yeni iz türü eklerken** şu soruyu yanıtlayın: Birbirini tanımayan iki site bu değeri paylaşabilir mi? Cevap evet ise iz `src/scoring.ts` içinde destekleyici kalmalı.

Puanlama kurallarını değiştirirseniz `npm run benchmark` sonucunu da yazın. Kuralları `holdout` kümesine bakarak ayarlamayın; o küme yalnızca sınama için.

Her düzeltmeye, düzeltme olmadan başarısız olan bir test ekleyin. Testler ağa çıkmamalı ve gerçek kişi ya da şirket verisi içermemeli. Çalışma zamanı bağımlılığı eklemiyoruz.
