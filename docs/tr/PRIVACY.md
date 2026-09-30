# Gizlilik politikası

_Son güncelleme: 2026-09-30_

**CleanLens** eklentisi ve `cleanlens` CLI'ı tamamen sizin makinenizde çalışır.

## Ne yaparlar

- Açılan klasör / hedef dizin içindeki kod dosyalarını ve Git geçmişini okurlar.
- Yalnızca yerel olarak harici komutlar çalıştırırlar: `git log`, `git diff`, `git cat-file`, `git rev-parse`.
- Son analiz sonucunu VS Code oturum belleğinde tutarlar (eklenti) veya standart çıktıya yazarlar (CLI) ve commit başına sonuçları makinenizdeki yerel bir önbellekte saklarlar.
- Proje kökündeki `.clean-code-tracker.json` yapılandırma dosyasını yazarlar — yalnızca siz onayladıktan sonra (eklenti) veya asla (CLI).

## Ne yapmazlar

- **Hiçbir ağ isteği yapmazlar.** Hiçbir kod, rapor veya geliştirici verisi herhangi bir sunucuya veya hizmete gönderilmez.
- Oturum açma veya GitHub token'ı gerektirmezler.
- Telemetri, analitik veya çökme raporu toplamazlar.
- Analiz sırasında kodu değiştirmezler.
- Açılan klasörün dışındaki hiçbir şeye erişmezler (yerel depolama dizinindeki önbellek dosyası hariç).

## Katkıcı e-postaları

Atama, Git geçmişinizde zaten kayıtlı olan yazar e-postasını kullanır ve bunu panoda ve raporlarda gösterir. Kimlikleri birleştirmek veya maskelemek için bir `.mailmap` dosyası kullanın.

## İzinler

Eklenti, depo üzerinde Git komutları çalıştırdığı için Güvenilmeyen Çalışma Alanlarını (Untrusted Workspaces) desteklemez; analiz çalıştırmadan önce projeye güvendiğinizden emin olun.
