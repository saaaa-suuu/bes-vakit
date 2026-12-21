# Beş Vakit

Beş vakit namazını haftalık takip etmek için basit bir telefon uygulaması.

- Uygulama `docs/` klasöründe (GitHub Pages buradan yayınlar).
- Bilgisayarda denemek için: `node serve.js`, sonra http://localhost:5175
- Yeni ay eklemek için: `docs/app.js` içindeki `END` tarihini değiştir.

Kayıtlar sadece kullanıcının telefonunda durur.

- Namaz vakitleri (kaynak: Diyanet): her şehir için `docs/times/<numara>.json`, şehir listesi `docs/cities.js`. Den Haag ayrıca `docs/times.js` içinde (varsayılan şehir, eski widget'lar da bunu okur).
- Her yayında `docs/sw.js` içindeki `CACHE` numarasını artır; telefonlar yeni sürümü böyle alır.
- Android uygulaması (`android/`): siteyi uygulama içinde açar, widget da içindedir. Site değişince uygulama kendiliğinden güncellenir; yeni APK sadece `android/` değişince gerekir.
