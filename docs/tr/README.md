# CleanLens dokümantasyonu

[English](../README.md) · [العربية](../ar/README.md) · **Türkçe**

Bu klasör CleanLens'in eksiksiz teknik dokümantasyonudur: VS Code eklentisi, `cleanlens` komut satırı aracı ve ikisinin paylaştığı analiz motoru. Her dosya projenin bir bölümünü anlatır. İlk seferde sırayla okuyun, sonra doğrudan ihtiyacınız olan dosyaya geçin.

> Ana [README](../../README.md) dosyası ürün sayfasıdır (VS Code Marketplace'te de gösterilir). Bu dokümanlar daha derine iner: her modülün nasıl çalıştığı, neden böyle çalıştığı ve nasıl değiştirileceği.

## Buradan başlayın

| # | Doküman | Kapsamı |
|---|---|---|
| 01 | [Genel bakış ve temel kavramlar](01-overview.md) | CleanLens ne yapar, hangi sorunu çözer ve diğer tüm dokümanlarda kullanılan terimler |
| 02 | [Başlarken](02-getting-started.md) | Eklentiyi ve CLI'ı kurup ilk kez çalıştırmak |

## Nasıl çalışır (iç yapı)

| # | Doküman | Kapsamı |
|---|---|---|
| 03 | [Mimari](03-architecture.md) | Katmanlar, modül haritası, 7 adımlı işlem hattı, modüller arası veri akışı |
| 04 | [Git katmanı](04-git-layer.md) | Depo kontrolleri, commit listesi, diff'ler, blob okuma, geliştirici kimliklerinin birleştirilmesi |
| 05 | [Analizörler](05-analyzers.md) | Dosya tarama, glob eşleştirme, JS/TS ve Python analizörleri, tekrar tespiti, gizli bilgi ve isim sezgileri |
| 06 | [Kural başvurusu](06-rules-reference.md) | 14 kuralın her biri ayrıntılı: tam tespit mantığı, seçenekler, yanlış pozitif notları |
| 07 | [Atama motoru](07-attribution-engine.md) | Commit'lerin yeniden oynatılması, parmak izleri, atama durumu ve güven düzeyi |
| 08 | [Puanlama](08-scoring.md) | Clean Code Score formülü, Bayesçi büzülme, güven seviyeleri, sıralama, hesaplanmış örnek |
| 09 | [Önbellek ve performans](09-caching-and-performance.md) | Commit başına önbellek, geçersiz kılma, eşzamanlılık, hız ipuçları |

## Kullanım ve yapılandırma

| # | Doküman | Kapsamı |
|---|---|---|
| 10 | [Yapılandırma başvurusu](10-configuration-reference.md) | `.clean-code-tracker.json` içindeki her anahtar, yerel geçersiz kılma dosyası, VS Code ayarları, CLI bayrakları ve hangisinin geçerli olduğu |
| 11 | [**Özelleştirme kılavuzu**](11-customization-guide.md) | **CleanLens'i ekibinize göre ayarlamak: katılık, gürültü, puanlama, kimlikler, geçmiş ve CI için tarifler** |
| 12 | [VS Code eklentisi](12-vscode-extension.md) | Komutlar, kenar çubuğu görünümleri, pano, satır içi tanılar |
| 13 | [CLI](13-cli.md) | Her bayrak, çıktı biçimleri, çıkış kodları, CI ve pre-commit entegrasyonu |
| 14 | [Rapor şeması](14-report-schema.md) | `--json` ile üretilen JSON `ProjectReport`, alan alan |
| 18 | [**Yük testi**](18-stress-testing.md) | **Performance görünümü: herhangi bir siteye veya API'ye yük testi yapın, kaç kullanıcıyı kaldırdığını ve nerede çöktüğünü bulun** |

## Katkı ve proje

| # | Doküman | Kapsamı |
|---|---|---|
| 15 | [Geliştirme kılavuzu](15-development.md) | Derleme, test, lint, hata ayıklama, CI, sürüm yayınlama; kural veya dil ekleme |
| 16 | [Web sitesi](16-website.md) | `website/` içindeki Next.js tanıtım sayfası |
| 17 | [Sınırlamalar, sorun giderme ve SSS](17-limitations-faq.md) | Bilinen sınırlar, yaygın sorunlar ve çözümleri |

## Diğer belgeler

- [RULES.md](RULES.md) — Eklenti paketiyle birlikte gelen kısa kural tablosu.
- [PRIVACY.md](PRIVACY.md) — Gizlilik politikası: ağ bağlantısı yok, telemetri yok.
- [CHANGELOG.md](../../CHANGELOG.md) — Sürüm geçmişi (İngilizce).
- [CONTRIBUTING.md](../../CONTRIBUTING.md) — Kısa katkıda bulunma listesi (İngilizce).
- [README.ar.md](../../README.ar.md) — Arapça ürün sayfası.
