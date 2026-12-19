# Sakin

**Az paylaş, çok oku.** Kitap, müzik, spor ve film/dizi sevenler için sakin bir sosyal ağ.

Günde en fazla iki gönderi paylaşılır, beğeni sayıları yarışa dönüşmez ve akışın bir sonu vardır. Sonsuz kaydırma, öneri algoritması ve kırmızı bildirim sayacı yoktur.

![Sakin'in ana ekranı: selamlama ve yazma alanı, hobi sekmeleri, gönderi kartları](docs/goruntuler/akis.jpg)

Ders projesi olarak Gülnur Kıran tarafından tasarlandı ve geliştirildi.

## Özellikler

**Paylaşım**
- Günde 2 gönderi (Türkiye saatiyle gece yenilenir), en fazla 500 karakter, isteğe bağlı fotoğraf ve emoji
- Yarım kalan yazı tarayıcıda saklanır
- Bağlantılar tıklanır; Spotify bağlantısı kapağı ve adıyla kart olarak görünür

**Etkileşim**
- Üç tepki: Önerdim, İlham aldım, Denemek istiyorum. Sayıları ve kimin verdiğini yalnızca gönderinin sahibi görür
- Yorum, yanıt ve yorum beğenisi; yorumlar yalnızca gönderi sahibine ve arkadaşlarına açıktır
- Kaydettiklerin ve Denemek istediklerin listeleri

**Arkadaşlık ve bildirimler**
- Ada göre arama, ortak hobiye göre kişi önerisi, karşılıklı arkadaşlık
- Anlık bildirim kutusu, zilde küçük bir nokta ve bildirim listesi; sayı gösterilmez

**Görünüm**
- Aydınlık ve karanlık mod, telefona uyum, altı hazır profil kapağı

## Teknolojiler

| Katman | Kullanılan |
| --- | --- |
| Ön yüz | HTML, CSS, JavaScript (ES modülleri); framework ve derleme adımı yok |
| Sunucu | Node.js 24, Express 4, express-session |
| Veritabanı | SQLite (better-sqlite3), tek dosya |
| Güvenlik | bcryptjs ile şifre özeti, oturum çerezi, giriş deneme sınırı |
| Test | `node:test` |

## Çalıştırma

Node.js 24 gerekir (`node -v`). Depo klasöründe:

```
cd backend
npm ci
copy .env.example .env
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini aç. Ön yüz ve API aynı sunucudan gelir; veritabanı ilk açılışta demo verisiyle kendiliğinden kurulur.

Demo hesabı: `deniz@ornek.com`, şifre `sakin1234`. Diğer demo hesapları ayse, mert, can, zeynep ve elif (@ornek.com, aynı şifre).

| Komut (`backend/` içinde) | Ne yapar |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu; kod değişince yeniden başlar |
| `npm test` | Bütün testler; kendi geçici veritabanlarını kullanır |
| `npm run db:reset` | Geliştirme veritabanını siler, demo verisiyle yeniden kurar |

### Canlı test ortamı

Arkadaşlarla gerçek kullanım içindir ve geliştirme ortamından ayrıdır: 3100 portu, ayrı veritabanı (`backend/data/canli.db`), demo verisi yok, kayıt davet koduyla.

```
cd backend
npm run canli:kur
npm run canli
```

`canli:kur` yalnızca ilk seferde gerekir: `backend/.env.canli` dosyasını oluşturur ve davet kodunu yazar. Bu dosya depoya girmez.

İnternete açmak için `cloudflared` kurulu olmalı. İkinci bir terminalde:

```
cd backend
npm run canli:tunel
```

Çıkan `https://….trycloudflare.com` adresini davet koduyla birlikte paylaş. Adres geçicidir: bilgisayar uyursa ya da tünel kapanırsa çalışmaz, yeniden açınca değişir.

### Ön yüzü sunucusuz açma

Ön yüz, tarayıcı içindeki sahte sunucuyla (`frontend/js/mock-server.js`) tek başına da çalışır. Depo klasöründe:

```
python -m http.server 5500 --directory frontend
```

`http://localhost:5500/?veri=sahte` adresini aç; tarayıcı bu modu hatırlar. Gerçek sunucuya dönmek için herhangi bir sayfayı `?veri=gercek` ile aç.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `backend/src/` | Express sunucusu: adresler, iş kuralları, veritabanı şeması, demo verisi |
| `backend/tests/` | Otomatik testler |
| `frontend/` | Sayfalar, stiller ve betikler; ortak parçalar `js/ortak/` altında |
| `docs/` | API sözleşmesi, proje rehberi, ekran görüntüsü |

Veritabanı ve yüklenen fotoğraflar `backend/data/` altında tutulur, depoya girmez.

## Belgeler

- [docs/api-sozlesmesi.md](docs/api-sozlesmesi.md): bütün API adresleri, nesneler ve hata kodları. API'nin tek doğru tanımıdır.
- [docs/ekip-rehberi.md](docs/ekip-rehberi.md): iş kuralları, veritabanı şeması ve kurulum ayrıntıları. Proje başında üç kişilik bir ekip için yazıldı; içindeki görev dağılımı artık geçerli değildir.

## Geliştirme düzeni

`main` her zaman çalışan sürümdür. Değişiklikler `kisi3-arayuz` dalında yapılır, testler geçince Pull Request ile "Squash and merge" yapılarak birleştirilir.
