# 18 — Yük testi (Performans)

CleanLens, kenar çubuğundaki **Performance** görünümünde bir yük ve stres testi
aracıyla gelir. Herhangi bir web sitesini, sayfayı veya API'yi verin; size
**aynı anda kaç kullanıcıyı kaldırdığını, nerede ve neden çöktüğünü ve saniyede
kaç isteği sürdürebildiğini** tarayıcıda açabileceğiniz bir raporla söyler.

Sunucuyla yalnızca HTTP üzerinden, bir tarayıcı gibi konuşur. Test ettiğiniz
projeye hiçbir şey kurmanız gerekmez; yerel sunucuda, staging'de ve canlı ortamda
aynı şekilde çalışır.

## Gereksinimler

| Ne | Neden |
|---|---|
| macOS veya Linux | Araç `bash` ile çalışır. Windows'ta VS Code'u WSL ile kullanın. |
| Python 3.9+ (`PATH` içinde `python3`) | Test motoru Python ile yazılmıştır. |
| İlk çalıştırmada internet | İlk çalıştırma özel bir Python ortamı oluşturur ve paketlerini kurar (yaklaşık bir dakika). |
| Google Chrome (isteğe bağlı) | Yalnızca **giriş sonrası sayfa** testi için; sayfayı gizli bir tarayıcıda açar. |
| Docker Desktop (isteğe bağlı) | Yalnızca projenizi seçtiğiniz **sunucu özellikleriyle** çalıştırmak için. |

Python ortamı, raporlar ve çalışma durumu eklentinin kendi depolama klasöründe
tutulur; eklenti güncellemelerinden sonra da kalır ve projenize asla dokunmaz.

## İlk testinizi çalıştırın

1. Etkinlik Çubuğu'nda **CleanLens** simgesini, ardından **Performance**
   görünümünü açın.
2. **Run a stress test** düğmesine tıklayın. İlk seferde Python paketleri
   kurulurken bir bildirim görünür.
3. Test sayfası VS Code içinde açılır. **Neyi test edeceğinizi** seçin,
   ayrıntıları doldurun, **kaç kullanıcı** olacağını seçin ve
   **Testi başlat** düğmesine basın.
4. İlerlemeyi canlı izleyin: her yük seviyesi, başarı oranı, yanıt süresi ve
   bir karar. Bittiğinde **Raporu aç** düğmesine basın.

> Test sayfası VS Code'un görüntüleme dilini (varsayılan İngilizce, Arapça veya
> Türkçe) ve açık ya da koyu temasını izler. Kenar çubuğundaki Performance
> görünümü, diğer CleanLens görünümleri gibi İngilizcedir.

Aynı sayfa tarayıcınızda da çalışır: Performance görünümünün üstündeki
**Open in browser** düğmesi.

### Neyi test edebilirsiniz

| Seçenek | Ne zaman kullanılır |
|---|---|
| **Bir web sitesi veya bağlantı** | Herkese açık bir sayfa veya bir API uç noktası. En hızlısı: bir veya daha fazla bağlantı yapıştırıp başlayın. GET, POST, JSON gövdesi ve Bearer token desteklenir. |
| **Giriş sonrası bir sayfa** | Bir panel veya oturum gerektiren herhangi bir sayfa. Sayfayı gizli bir tarayıcıda açar, sayfanın yaptığı her isteği kaydeder ve sonra birçok kullanıcı birlikte açmış gibi tekrarlar. Token, oturum çerezi veya **kullanıcı adı ve parola** ile giriş yapılır: gizli bir tarayıcı sitenin giriş formunu doldurur, ardından tüm sanal kullanıcılar bu oturumu kullanır (bir test hesabı kullanın; yalnızca sıradan giriş formları, iki adımlı doğrulama, CAPTCHA veya Google / Microsoft girişi değil; parola asla kaydedilmez ve günlüğe yazılmaz). |
| **Senaryo: art arda birkaç adım** | Bir ziyaretçinin yaptıkları, gerçek bir ziyaret gibi: `.yaml` veya `.json` dosyasına yazılmış adımlar (giriş → gezinme → dosyalarla form gönderme…); her adım bir öncekinin döndürdüğünü kullanır. Sayfa **VS Code'da açık projede** bulduğu akış dosyalarını listeler; **Projeden dosya seç** VS Code'un dosya penceresini orada açar. Hazır örnekler de listelenir; **Projemde örnek oluştur** düğmesi projeye açıklamalı bir `stress-tests/example-scenario.yaml` yazar ve açar. |

### Kaç kullanıcı

| Seçenek | Ne yapar |
|---|---|
| **Seçtiğim seviyeler** | Sabit kullanıcı sayılarını çalıştırır, ör. `10,50,100`. Gerçek siteler için güvenlidir. |
| **Sınırı otomatik bul** | Site durana kadar kullanıcıları ikiye katlar, sonra kesin sınırı daraltır. |
| **Gelişleri N saniyeye yay** | Kullanıcılar aynı anda değil, kademeli olarak gelir. |

### Sunucu özellikleri

Test sayfasının 3. kartı (**Sunucu özellikleri**) yükü hangi sunucunun alacağını belirler:

| Seçenek | Ne olur |
|---|---|
| **Sunucu olduğu gibi** | Yazdığınız bağlantılar, şu an onları çalıştıran makinede doğrudan test edilir. |
| **Projemi seçtiğim özelliklerle çalıştır** | Projeniz Docker'da seçtiğiniz CPU, bellek ve worker sınırlarıyla başlar, test edilir; sonunda sunucu ve verileri silinir, testi durdursanız bile. |

Seçilen özelliklerle sayılar dizüstü bilgisayarınızın değil, **gerçek
sunucunuz boyutundaki bir sunucunun** sonuçlarıdır; "küçük paket yeter mi, orta
mı gerekir?" sorusunu aynı testi ikisinde çalıştırarak yanıtlarsınız.

- **Özellikler:** hazır bir boyut (küçük, orta, büyük, canlı ortam) veya
  **Kendi özelliklerim**: CPU çekirdeği, GB cinsinden bellek,
  worker ve worker başına thread. Veritabanı SQLite (yerel veritabanınızın bir
  kopyası), boş bir PostgreSQL veya **PostgreSQL (yerel veritabanımın kopyası)**
  olabilir: yerel veritabanınız olduğu gibi, yalnızca okunarak kopyalanır (asıl
  veri hiç değişmez) ve test sunucusuyla birlikte silinir. Adresini sayfaya
  yazın (`postgresql://user:password@localhost:5432/mydb`) veya projenin
  `server.yaml` dosyasında `postgres.source` olarak bir kez ayarlayın. Adres
  günlüğe asla yazılmaz.
- **Proje:** bir kez `server.yaml` içinde tanımlanır (nasıl derlendiği, başlatma
  komutu, portu, veritabanı). Sayfada **Proje ekle** düğmesine
  basın veya **CleanLens: Add Stress Test Project** komutunu çalıştırın:
  CleanLens dosyayı bir şablondan oluşturup açar. `context` değerini projenizin
  klasörü yapın ve başlatma komutunu düzenleyin. Projeleriniz eklentinin
  depolama klasöründe tutulur ve güncellemelerden sonra da kalır.
- **Neyi test edeceğiniz:** **bir web sitesi veya bağlantı** seçeneğinde yalnızca
  yolu yazın, ör. `/api/items/`; başlatılan sunucuya gider. Kullanıcı
  yolculuğu otomatik olarak projenin API'sine gönderilir.
- İlk çalıştırma projenin imajını derler ve birkaç dakika sürer. Rapor,
  özellikleri ve sunucunun en yüksek CPU ve bellek kullanımını kaydeder.

## Site tokeni reddettiğinde

- **Token biçimi**: sitenin tokenin önüne yazdığını seçin: Bearer (varsayılan), JWT,
  Token veya yalnızca token. Kontrol için siteyi açın, F12, Network, bir veri
  isteğine tıklayın ve Request Headers altındaki `Authorization`'a bakın.
- **Tokeni tarayıcının Local Storage'ına da koy** (girişten sonraki sayfa): sayfası
  tokeni Local Storage'dan kendisi okuyan siteler için. Kopyaladığınız anahtarı
  yazın (genellikle `accessToken`). Bu olmadan böyle bir sayfa doğrudan giriş
  ekranına gider; test artık durur ve bunu söyler.
- Sunucu girişi reddettiğinde **sunucunun kendi mesajı** gösterilir, örneğin
  "Given token not valid for any token type" (süresi dolmuş veya yanlış token) ya da
  "Authentication credentials were not provided." (yanlış biçim veya site çerez bekliyor).
- Token teste ortam değişkeniyle aktarılır: artık teknik günlükte görünmez.
- Token sürekli süresi doluyorsa **Kullanıcı adı ve parola** kullanın: gizli bir
  tarayıcı her testte giriş yapar ve sitenin verdiği oturumu alır.

## Yükten önce: kontrol ziyareti

Her test, herhangi bir yük gönderilmeden önce tek bir küçük ziyaretle başlar.

- Sunucu girişi reddederse (**401 / 403**: süresi dolmuş, eksik veya yanlış token ya
  da çerez), test **hemen durur** ve bunu söyler. Yalnızca ret alan bir test hiçbir
  şey ölçmez: bir isteği reddetmek sunucu için ucuzdur, site etkilenmemiş görünür.
- Site hiç yanıt vermezse test yine durur.
- Bir seviye başarısız olduğunda üst seviyeler **atlanır** (site zaten çökmüştür).
  Yine de çalıştırmak için komut satırında `--keep-going` ekleyin.
- Giriş testin ortasında reddedilmeye başlarsa (süresi dolan token), karar
  **Ölçülmedi: giriş reddedildi** olur, asla "Hazır değil" değil.

## Yayın kararı

Test sayfasındaki 05. adım (**Yayına hazır mı?**) sonucu yayınla / yayınlama
kararına çevirir.

- **Aynı anda beklenen ziyaretçi (zirve):** bu sayı, seçtiğiniz seviyelerde olmasa
  bile her zaman test edilir.
- **Yükü şu süre koru** 1, 2 veya 5 dakika: her sanal kullanıcı her seviyede,
  ziyaretini bir kez yapmak yerine bu süre boyunca tekrarlar. Bir sunucu kısa bir
  dalgayı atlatıp bir dakika sonra çökebilir (bellek, veritabanı bağlantıları,
  büyüyen kuyruk) ve bunu yalnızca sürekli yük gösterir. Araç her seviyenin ilk
  üçte birini son üçte biriyle karşılaştırır ve zamanla kötüleşen seviyeyi işaretler.

| Karar | Anlamı |
|---|---|
| **Yayına hazır** | Beklenen zirvenin 1,5 katında veya üstünde sağlıklı |
| **Hazır, ama pay az** | Beklenen zirvede sağlıklı, ama 1,5 katında sağlıklı olduğu gösterilmedi |
| **Riskli** | Beklenen zirvede çalışıyor ama yavaş, hatalı ya da yük sürdükçe kötüleşiyor |
| **Yayına hazır değil** | Beklenen zirvede veya ona varmadan başarısız oldu |
| **Beklenen yükte test edilmedi** | Hiçbir seviye beklenen zirveye ulaşmadı |

Kararın bir **güven** düzeyi de vardır: yük bir dakika veya daha uzun sürdüyse
yüksek, daha kısa sürekli yükte orta, yalnızca tek seferlik yükte düşük. Kararı
yüksek güvenli bir sonuca göre verin ve canlı site yerine canlı ortamla aynı
özelliklere sahip bir staging kopyasını test edin.

## Sonuçları okumak

Her seviye bir karar alır:

| Karar | Koşul | Anlamı |
|---|---|---|
| **Geçti** | başarı ≥ %99 ve p95 < 2 sn | Kullanıcılar hiçbir şey fark etmez |
| **Yavaş** | başarı ≥ %95 ve p95 < 5 sn | Çalışır ama kullanıcılar bekler |
| **Başarısız** | diğer her durum | Çok hata veya çok uzun bekleme |

**p95**, kullanıcıların %95'inin işini bitirdiği süredir. Yavaş kuyruğu gizleyen
ortalamadan daha önemlidir.

Raporun üstündeki özet önemli dört sayıyı verir: **güvenli sınır** (geçen en
yüksek seviye), **hâlâ çalıştığı** seviye, **çöktüğü** seviye ve
**saniyedeki en yüksek istek sayısı**. Site çöktüğünde rapor nedeni sade bir
dille söyler; örneğin "sunucu yeni bağlantıları reddetti" veya "istekler zaman
aşımına uğradı".

### Geçmiş raporlar

Performance görünümündeki **Reports** listesi tüm geçmiş testleri en yeniden
başlayarak, güvenli sınır, çöktüğü seviye ve en yüksek istek/sn ile gösterir.
Tam raporu tarayıcıda açmak için birine tıklayın. Görünümün `…` menüsündeki
**Open Reports Folder** dosyaları gösterir: her test bir HTML rapor, aynı raporun
Arapçasını ve ham `.json` dosyasını yazar.

## Güvenli test

- Test sayfası yalnızca `127.0.0.1` üzerinde dinler ve her işlem her başlatmada
  değişen gizli bir anahtar ister; tarayıcınızda açık başka siteler test
  başlatamaz.
- **Yalnızca sahibi olduğunuz veya test izniniz olan sunucuları test edin.**
  Başkasının sitesine yük testi bir saldırı gibi görünebilir.
- Makinenizde olmayan bir sunucuyu test etmek kırmızı bir uyarı gösterir ve
  sahibi olduğunuzu onaylayana kadar başlamaz. Uzak bir sunucuda
  **Sınırı bul** veya 1.000'den fazla kullanıcı, sitenin durabileceğini kabul
  ettiğinize dair ikinci bir onay ister.
- Canlı ortam yerine staging'i tercih edin. Canlı ortamda küçük seviyelerle
  başlayın ve yoğun saatlerin dışında çalıştırın.
- Aynı anda tek test çalışır. **Testi durdur** onu güvenle durdurur.

## Komutlar

| Komut | Ne yapar |
|---|---|
| CleanLens: Open Performance (Stress Test) | Gerekirse test servisini başlatır ve test sayfasını VS Code içinde açar |
| CleanLens: Open Stress Test in Browser | Aynı sayfayı tarayıcınızda açar |
| CleanLens: Add Stress Test Project | Seçilen özelliklerle test için şablondan bir projenin `server.yaml` dosyasını oluşturur |
| CleanLens: Stop Stress Test Service | Servisi ve çalışan testi durdurur (durum satırındaki durdurma simgesi de) |
| CleanLens: Show Stress Test Log | Servisin çıktısı; bir şey başarısız olduğunda işe yarar |
| CleanLens: Refresh Performance Reports | Rapor listesini yeniden yükler |
| CleanLens: Open Stress Test Reports Folder | Raporların bulunduğu klasörü açar |

## Sorun giderme

| Sorun | Çözüm |
|---|---|
| "Stress testing needs bash and Python 3" | Windows'tasınız: klasörü VS Code'da WSL ile açın. |
| Başlattıktan hemen sonra "stress-service exited" | `python3` yok veya çok eski. Python 3.9+ kurup tekrar deneyin. Ayrıntılar **Show Stress Test Log** içinde. |
| İlk başlatma uzun sürüyor | Python paketlerini kuruyor. Sonraki başlatmalar bir saniye sürer. |
| "No Chromium found" (giriş sonrası sayfa) | Google Chrome kurun. |
| Sunucu özelliklerinde "Docker çalışmıyor" | Docker Desktop'ı başlatın, ardından **Listeyi yenile** düğmesine basın. |
| "The server did not come up" | Projenin konteyneri başlarken durdu: sayfadaki günlük nedenini gösterir (çoğunlukla `server.yaml` içindeki başlatma komutu veya `context`). |
| Her seviye bağlantı hatalarıyla hemen başarısız | Adres yanlış veya sunucu kapalı: önce bağlantıyı tarayıcıda açın. |
| Uzak bir site düşük seviyelerde `429` ile başarısız | Hız sınırı tek adresten gelen tekrarlı istekleri engelliyor. Daha yüksek sınırlı bir staging kopyasını test edin. |
