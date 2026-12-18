# Sakin Sosyal Ağ — proje kuralları

Hobi temalı, sakin kullanımlı basit bir sosyal ağ. 3 kişilik ders projesi. Kodu yazmadan önce `docs/ekip-rehberi.md` ve `docs/api-sozlesmesi.md` okunur; bu iki dosya ile kod çelişirse dokümanlar doğrudur.

## Yığın

- Node.js 24, npm, ES modülleri (`import`/`export`, `require` yok).
- Arka yüz: Express 4, express-session, better-sqlite3, bcryptjs, dotenv. Bu listenin dışında paket eklenmez.
- Ön yüz: düz HTML, CSS, JavaScript; framework ve derleme adımı yok.
- Test: `node:test`. Geliştirme sunucusu: `node --watch`.

## Dosya sahipliği

- `frontend/`, `docs/` ve kök dosyalar: Kişi 3.
- `backend/` iskeleti, kullanıcı, arkadaşlık, bildirim noktası: Kişi 1 (`auth`, `users`, `friends`, `hobbies`, `notifications` dosyaları, `app.js`, `config.js`, `schema.sql`, `package.json`).
- `backend/` gönderi, akış, tepki, yorum, şikayet: Kişi 2 (`posts`, `feed`, `comments`, `reports` dosyaları, `utils/badwords.js`).
- Çalışılan dalın sahibinin dosyaları dışında dosya değiştirme. Başka birinin dosyasında değişiklik gerekiyorsa değiştirmek yerine bunu söyle.

## Kod kuralları

- Kodda isimler İngilizce `snake_case` (tablo, sütun, JSON alanı). Kullanıcıya görünen metinler Türkçe.
- Sabit değerler: tepki türleri `onerdim`, `ilham_aldim`, `denemek_istiyorum`; arkadaşlık durumu `bekliyor`, `kabul`, `red`. Hobi id'leri: 1 Kitap, 2 Müzik, 3 Spor, 4 Film/Dizi.
- Sayısal sınırlar `backend/src/config.js`'ten okunur, koda gömülmez.
- Başarılı yanıt `{ "data": ... }`, hatalı yanıt `{ "error": { "code", "message" } }`. Hata kodları yalnızca `docs/api-sozlesmesi.md`'deki listedendir.
- Zamanlar UTC ISO 8601. Günlük gönderi sınırı Türkiye saatine göre (UTC+3) hesaplanır.
- Tepki sayıları yalnızca gönderi sahibine döner (`reaction_counts`, diğerlerine `null`). Kimin hangi tepkiyi verdiğini de yalnızca sahibi görür (`GET /api/posts/:id/reactions`).
- Profil ve gönderi fotoğrafı istemciden `data:image/...;base64,` verisi olarak gelir; sunucu dosya imzasını kontrol edip `backend/data/<veritabanı>-uploads/` altına yazar ve `photo_url`/`image_url` alanında yalnızca `/uploads/<ad>` yolunu saklar (ya da `https://` bağlantısı).
- Ön yüzde kullanıcı metni `textContent` ile basılır, `innerHTML` kullanılmaz. Tüm istekler `frontend/js/api.js` üzerinden geçer.
- Tarayıcının kendi `alert()`, `confirm()`, `prompt()` kutuları kullanılmaz; onay için `frontend/js/ortak/dialog.js` içindeki `confirmDialog` kullanılır (geri alınamayan işlemde `tone: "danger"`).
- Satır sonu LF, girinti 2 boşluk, UTF-8 (`.editorconfig`). Var olan dosyaların biçimini toplu değiştirme.

## Tasarım

- Renkler: arka plan `#F3EDE1`, kart çerçevesi `#CFC8B8`, vurgu `#5E7F6B`, metin `#2B2B2B`. Parlak kırmızı, neon, gölge yok; neredeyse hiç animasyon yok (tek sürekli hareket arka plandaki soluk yaprak dallarının yavaş salınımı, `js/ortak/leaves.js`). Zeminin kenarlarında çok hafif bir koyulaşma vardır (`--color-vignette`).
- Yazı tipleri: arayüz Inter, gönderi metni Lora. Renk ve boşluklar `frontend/css/tokens.css`'teki CSS değişkenlerinden gelir.
- Aydınlık/karanlık mod: renkler `tokens.css`'te iki blokta tanımlıdır (`:root` ve `:root[data-theme="dark"]`). Yeni bir renk değişkeni eklenirse ikisine de eklenir; CSS ve JS içine sabit renk yazılmaz. Her sayfanın `<head>` kısmında `js/ortak/theme-boot.js` CSS'ten önce yüklenir.
- Üç renk katmanı: krem zemin, açık adaçayı "kişisel alan" (yazma alanı, profil kartı), beyaz gönderi kartları.
- Simgeler `frontend/js/ortak/icons.js`'teki çizgi simgelerden gelir (`icon()`, `hobbyIcon()`); dışarıdan ikon kütüphanesi ve emoji kullanılmaz.
- Fotoğrafı olmayan kullanıcının avatarı, kullanıcı numarasına göre 6 yumuşak tondan birini alır (`avatar.js`); aynı kişi her ekranda aynı renktedir.
- Tek sütun, yaklaşık 640 px genişlik; mobilde aynı yapı.
- Bildirimler sayı değil, küçük bir nokta. Kırmızı sayaç yok.
- Hata ve uyarı dili yumuşak ve yargılamayan (örnek: "Bugünkü hakların doldu, yarın görüşürüz.").

## Git

- `main`'e doğrudan commit veya push yok; iş kişinin kendi dalında yapılır (`kisi1-kullanici`, `kisi2-gonderi`, `kisi3-arayuz`).
- Commit mesajı biçimi: `kisiN: ne yapıldı`.
- `git push --force` kullanılmaz.
