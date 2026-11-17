# 06 — Kural başvurusu

CleanLens'te **14 kural** vardır. Her biri `.clean-code-tracker.json` içinde `rules.<ruleId>` altında yapılandırılır:

```json
"maxFunctionLines": { "enabled": true, "severity": "medium", "limit": 60 }
```

| Alan | Tip | Anlamı |
|---|---|---|
| `enabled` | boolean, zorunlu | Kural yalnızca bu `true` ise çalışır. |
| `severity` | `low` \| `medium` \| `high` \| `critical`, zorunlu | İhlalin ağırlığını ve editördeki tanı düzeyini belirler. |
| `limit` | pozitif sayı, isteğe bağlı | Sayısal kurallar için eşik. |
| `options` | sayı/boolean nesnesi, isteğe bağlı | Kurala özgü ek ayarlar. |

## Özet

| Kural kimliği | Başlık | Kategori | Varsayılan önem | Varsayılan sınır / seçenekler | JS/TS | Python |
|---|---|---|---|---|:-:|:-:|
| `maxFunctionLines` | Uzun fonksiyon | structure | medium | `limit` 60 | ✅ | ✅ |
| `maxFileLines` | Büyük dosya | structure | medium | `limit` 700 (Django 900) | ✅ | ✅ |
| `maxParameters` | Çok fazla parametre | structure | medium | `limit` 6 | ✅ | ✅ |
| `maxComplexity` | Yüksek karmaşıklık | structure | high | `limit` 15 | ✅ | ≈ |
| `maxNestingDepth` | Derin iç içelik | structure | high | `limit` 5 | ✅ | ≈ |
| `detectDuplicateCode` | Yinelenen kod | duplication | medium | `options.minLines` 10 | ✅ | ✅ |
| `detectUnusedCode` | Kullanılmayan kod | hygiene | low | — | ✅ | yalnızca import'lar |
| `requireClearVariableNames` | Belirsiz isim | hygiene | low | — | ✅ | ✅ |
| `requireErrorHandling` | Eksik hata yönetimi | hygiene | medium | — | `await` | riskli çağrılar |
| `forbidEmptyCatchBlocks` | Boş catch bloğu | hygiene | high | — | ✅ | ✅ |
| `forbidHardcodedSecrets` | Koda gömülü gizli bilgi | hygiene | critical | — | ✅ | ✅ |
| `forbidDebugStatements` | Hata ayıklama ifadesi | hygiene | low | — | ✅ | ✅ |
| `requireSingleResponsibility` | Birden fazla sorumluluk | structure | medium | `options.maxMethods` 20 | ✅ | ✅ |
| `requireDocumentationForComplexCode` | Belgesiz karmaşık kod | structure | low | `options.complexityThreshold` 20 | ✅ | ✅ |

≈ = yaklaşık (sezgisel, aşağıya bakın).

Varsayılanlar [src/configuration/presets.ts](../../src/configuration/presets.ts) içindeki `BASE_RULES`'tan gelir. Yapılandırmada bir kuralın `limit`/seçeneği yoksa analizör aynı varsayılan değeri kullanır.

---

## Yapı kuralları

### `maxFunctionLines` — Uzun fonksiyon

- Kapsamı (ilk satırdan son satıra, dahil) `limit` değerinden büyük olan bir fonksiyonu **raporlar**.
- **JS/TS:** ok fonksiyonları ve metotlar dahil her fonksiyon benzeri düğüm. İç içe fonksiyonlar ayrıca ölçülür; dış fonksiyonun kapsamı onları içerir.
- **Python:** başlıktan son girintili satıra kadar `def` / `async def`.
- **Konum:** fonksiyonun tamamı (başlangıç → bitiş satırı). Fonksiyon adını taşır.

### `maxFileLines` — Büyük dosya

- `limit` değerinden fazla satırı olan bir dosyayı **raporlar**. Dosya başına tek ihlal, 1. satırda.
- Boş satırlar ve yorumlar dahil tüm satırları sayar.

### `maxParameters` — Çok fazla parametre

- `limit` değerinden fazla parametre bildiren bir fonksiyonu **raporlar**.
- **Python** `self`, `cls`, `*args` ve `**kwargs` parametrelerini yok sayar.
- **JS/TS** bildirilen her parametreyi sayar; yapı bozumlu (destructured) bir nesne tek parametre sayılır.

### `maxComplexity` — Yüksek karmaşıklık

- Döngüsel karmaşıklığı `limit` değerinden büyük olan bir fonksiyonu **raporlar**.
- **JS/TS:** 1 + her `if`, `?:`, döngü, `catch`, boş olmayan `case`, `&&`, `||`, `??`. İç içe fonksiyonlar dahil değildir.
- **Python (yaklaşık):** 1 + `if`/`elif`/`for`/`while`/`except`/`case` ile başlayan her gövde satırı + her `and`/`or`. İç içe fonksiyonlar *dahildir*.

### `maxNestingDepth` — Derin iç içelik

- `limit` değerinden daha derin iç içe geçmiş bir kontrol ifadesini **raporlar**.
- **JS/TS:** derinlik `if`, `for`, `for…in`, `for…of`, `while`, `do`, `switch` için artar. `else if` bir düzey **eklemez**. Sınırı aşan her ifade raporlanır.
- **Python (yaklaşık):** derinlik = `if/elif/else/for/while/with/try/except` satırlarında girinti ÷ 4. Sayım kapsayan `def`/`class` düzeylerini içerir; bu yüzden Python kodu eşdeğer JS kodundan daha önce sınıra ulaşır. Python projeleri için daha yüksek bir sınır düşünün.

### `requireSingleResponsibility` — Birden fazla sorumluluk

İki tetikleyici:

- `options.maxMethods` değerinden fazla metodu olan **bir sınıf** (JS/TS: metotlar, getter'lar, setter'lar; Python: sınıfın bir düzey içindeki `def`'ler).
- 1.5 × `maxFunctionLines.limit` değerinden **hem** uzun **hem de** 1.5 × `maxComplexity.limit` değerinden daha karmaşık olan **bir fonksiyon**. Bu tetikleyici diğer iki kuralın sınırlarını okur; onları değiştirmek bu kuralı da değiştirir.

Bu bir sezgidir. Aşağıdaki yanlış pozitif notlarına bakın.

### `requireDocumentationForComplexCode` — Belgesiz karmaşık kod

- Karmaşıklığı `options.complexityThreshold` değerine **eşit veya büyük** olan ve belgesi olmayan bir fonksiyonu **raporlar**.
- **JS/TS:** belge = fonksiyona bağlı bir JSDoc bloğu (`/** … */`). Düz bir `//` yorumu sayılmaz.
- **Python:** belge = ilk gövde satırındaki bir docstring.

---

## Tekrar kuralı

### `detectDuplicateCode` — Yinelenen kod

- En az `options.minLines` anlamlı satırdan oluşan (varsayılan 10, en az 3) ve boşluk normalleştirmesinden sonra daha önce görülmüş bir blokla aynı olan bir bloğu **raporlar**.
- 12 karakterden kısa satırlar, yalnızca parantez içeren satırlar, yorumlar ve import/export satırları yok sayılır; böylece şablon kod bu kuralı tetiklemez.
- Yinelenen blok başına bir ihlal; mesaj orijinalin nerede olduğunu söyler.
- HEAD taraması dosyalar arası kopyaları, commit yürüyüşü dosya içi kopyaları tespit eder. Bkz. [05 — Analizörler](05-analyzers.md#duplicatecodets--duplicate-blocks).

---

## Hijyen kuralları

### `detectUnusedCode` — Kullanılmayan kod

- **JS/TS:** adı dosyada **yalnızca bir kez** görünen bir import'u, modül düzeyinde dışa aktarılmamış bir değişkeni veya dışa aktarılmamış bir fonksiyon bildirimini raporlar. Tip bilgisi ve dosyalar arası analiz yoktur; bu yüzden yalnızca bariz durumlar bulunur. `_` ile başlayan adlar yok sayılır.
- **Python:** yalnızca kullanılmayan **import'ları** raporlar (ad dosyada bir kez görünür). `from x import *` yok sayılır.

### `requireClearVariableNames` — Belirsiz isim

- **Değişkenler (JS/TS):** izin listesinde olmayan 1–2 karakterlik adlar, rakamlı belirsiz kelimeler (`data1`, `tmp2`, `obj3`) ve rakamlı kısa harfler (`abc1`).
- **Parametreler ve fonksiyon/sınıf adları (iki dilde de):** yalnızca rakamlı belirsiz kelimeler ve harf+rakam birleşimleri. Geleneksel kısa adlara (`e`, `x`, `cb`, `i`) izin verilir.
- Serbest: `_` önekli adlar ve teknik adlar (`utf8`, `sha256`, `ipv6`, `oauth2`, `i18n`, `h1`, …).

### `requireErrorHandling` — Eksik hata yönetimi

- **JS/TS:** (aynı fonksiyon içinde) bir `try` bloğunun içinde olmayan ve bir `.catch(…)` / `.then(…)` zincirinin parçası olmayan bir `await`.
- **Python:** aynı fonksiyonun bir `try:` bloğu içinde olmayan ve `open(`, `requests.*(`, `urllib`, `json.load(s)(`, `socket.`, `subprocess.`, `os.remove(`, `shutil.`, `int(`, `float(` çağıran bir satır.
- Kod hataları çoğu zaman daha üst bir düzeyde (bir çatı veya çağıran fonksiyon) yönetir; bu yüzden en çok gürültü üretmesi muhtemel kural budur.

### `forbidEmptyCatchBlocks` — Boş catch bloğu

- **JS/TS:** ifade içermeyen bir `catch` cümlesi. Yalnızca yorum içeren bir catch boş sayılır.
- **Python:** gövdesi yalnızca `pass` veya `...` olan bir `except …:`.

### `forbidHardcodedSecrets` — Koda gömülü gizli bilgi

- Değişkenlere, nesne özelliklerine ve atamalara verilen dize değerlerini (JS/TS) ve atamaları veya satırdaki herhangi bir dizeyi (Python) denetler.
- Bilinen token biçimlerini (AWS, GitHub, Slack, JWT, `sk-…`, özel anahtarlar) veya gizli bilgiye benzeyen bir ada verilmiş kimlik bilgisine benzeyen bir değeri raporlar. `changeme`, `your_api_key`, `<token>`, `${VAR}`, `example` gibi yer tutucular yok sayılır.
- Varsayılan önem derecesi `critical`'dır: tek bir gizli bilgi sekiz `low` bulgu kadar ağırdır.

### `forbidDebugStatements` — Hata ayıklama ifadesi

- **JS/TS:** `console.log/debug/info/trace/dir/table(…)` ve `debugger`. `console.error` ve `console.warn` **serbesttir**.
- **Python:** `print(` ile başlayan bir satır ve her `breakpoint()`.

---

## Yanlış pozitifler ve nasıl ele alınır

| Kural | Tipik yanlış pozitif | Önerilen çözüm |
|---|---|---|
| `requireErrorHandling` | Bir çatı veya çağıran tarafından yönetilen hatalar | `low` seviyesine düşürün veya kapatın |
| `requireSingleResponsibility` | Büyük ama tutarlı sınıflar (örn. bir Django `ModelAdmin`, bir React sınıf bileşeni) | `maxMethods` değerini yükseltin |
| `requireDocumentationForComplexCode` | `//` yorumlarıyla belgeleyen ekipler | `complexityThreshold` değerini yükseltin veya kapatın |
| `maxNestingDepth` (Python) | Metotlar 2. derinlikten başlar | Çok iç içe Python kodu için `limit` değerini 6'ya çıkarın |
| `forbidDebugStatements` | `print`/`console.log`'un çıktının kendisi olduğu CLI'lar ve betikler | Betik klasörlerini hariç tutun veya kapatın |
| `detectUnusedCode` | Yalnızca yeniden dışa aktarma veya dize araması ile kullanılan adlar | `_` öneki ekleyin veya `low` seviyesine düşürün |
| `forbidHardcodedSecrets` | Sahte token içeren test verileri | Test verisi klasörünü hariç tutun |

Satır içi susturma yorumları yoktur. Kuralı ayarlayın veya yolu hariç tutun. Tarifler [11 — Özelleştirme kılavuzu](11-customization-guide.md) içindedir.

## Kural değişiklikleri ve önbellek

`rules` içindeki her değişiklik analiz yapılandırma hash'ini değiştirir; bu da commit başına önbelleği geçersiz kılar. Bir sonraki çalıştırma her şeyi yeni kurallarla yeniden analiz eder. Bkz. [09 — Önbellek ve performans](09-caching-and-performance.md).
