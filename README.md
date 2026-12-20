# Beş Vakit

Beş vakit namazını haftalık takip etmek için basit bir telefon uygulaması.

- Uygulama `docs/` klasöründe (GitHub Pages buradan yayınlar).
- Bilgisayarda denemek için: `node serve.js`, sonra http://localhost:5175
- Yeni ay eklemek için: `docs/app.js` içindeki `END` tarihini değiştir.

Kayıtlar sadece kullanıcının telefonunda durur.

- Namaz vakitleri: `docs/times.js` (Den Haag, kaynak: Diyanet). Eksik günleri aynı biçimde ekle.
- Her yayında `docs/sw.js` içindeki `CACHE` numarasını artır; telefonlar yeni sürümü böyle alır.
