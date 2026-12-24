# Beş Vakit

Beş vakit namazını haftalık takip etmek için basit bir telefon uygulaması.

- Uygulama `docs/` klasöründe (GitHub Pages buradan yayınlar).
- Bilgisayarda denemek için: `node serve.js`, sonra http://localhost:5175
- Yeni ay eklemek için: `docs/app.js` içindeki `END` tarihini değiştir.

Kayıtlar kullanıcının cihazında durur. Eşitleme açılırsa şifreli bir kopyası sunucuda da saklanır; anahtar (eşleştirme kodu) sunucuya hiç gitmez.

- Namaz vakitleri (kaynak: Diyanet): her şehir için `docs/times/<numara>.json`, şehir listesi `docs/cities.js`. Den Haag ayrıca `docs/times.js` içinde (varsayılan şehir, eski widget'lar da bunu okur).
- Her yayında `docs/sw.js` içindeki `CACHE` numarasını artır; telefonlar yeni sürümü böyle alır.
- Android uygulaması (`android/`): siteyi uygulama içinde açar, widget da içindedir. Site değişince uygulama kendiliğinden güncellenir; yeni APK sadece `android/` değişince gerekir.
- Eşitleme: uygulama tarafı `docs/sync.js` (sunucunun adresi `SYNC`), sunucu `server/` (Cloudflare Worker ve D1). Bilgisayarda denemek için `server/` içinde: `npx wrangler d1 execute besvakit-sync --local --file schema.sql`, sonra `npx wrangler dev`.
