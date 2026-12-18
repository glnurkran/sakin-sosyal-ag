# Sakin Sosyal Ağ

Hobi temalı, bilinçli ve sakin kullanım sunan basit bir sosyal ağ platformu. Kullanıcılar en az bir hobi seçer (Kitap, Müzik, Spor, Film/Dizi), arkadaş ekler, günde en fazla 2 gönderi paylaşır ve gönderilere tepki verir. Sonsuz kaydırma, beğeni sayısı ve algoritma yoktur.

Çalışmaya başlamadan önce **[docs/ekip-rehberi.md](docs/ekip-rehberi.md)** dosyasını oku. API'nin tek doğru tanımı **[docs/api-sozlesmesi.md](docs/api-sozlesmesi.md)** dosyasındadır.

## Ekip

| Kişi | Alan |
| --- | --- |
| Kişi 1 | Kullanıcı ve arkadaşlık (arka yüz) |
| Kişi 2 | Gönderi ve etkileşim (arka yüz) |
| Kişi 3 | Ön yüz, tasarım, doküman, depo yönetimi |

## Teknolojiler

- Node.js 24 LTS, npm
- Express 4, express-session, better-sqlite3, bcryptjs, dotenv
- SQLite (dosya: `backend/data/sakin.db`)
- Ön yüz: düz HTML, CSS, JavaScript (ES modülleri), derleme adımı yok

## Nasıl çalıştırılır

Node.js 24 gerekir (`node -v`). Depo klasöründe:

```
cd backend
npm ci
copy .env.example .env
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini aç. Ön yüz ve API aynı sunucudan gelir.

- İlk çalıştırmada veritabanı (`backend/data/sakin.db`) demo verisiyle kendiliğinden kurulur.
- Demo hesabı: `deniz@ornek.com`, şifre `sakin1234` (diğerleri: ayse, mert, can, zeynep, elif @ornek.com, aynı şifre).
- Demo verisine baştan dönmek için: `npm run db:reset` (sunucu açıkken de çalışır).
- Testler: `npm test`.
- Kod değiştikten sonra sayfa eski görünürse `Ctrl + F5` ile önbelleği atlayarak yenile.

### Canlı test ortamı (arkadaşlarla gerçek kullanım)

Geliştirme ortamından tamamen ayrıdır: ayrı port (3100), ayrı veritabanı (`backend/data/canli.db`), demo verisi yok, kayıt davet koduyla. Sahte sunucu dosyaları ve stil rehberi dağıtılmaz; güvenlik başlıkları, giriş deneme sınırı ve HTTPS'te güvenli çerez açıktır.

```
cd backend
npm run canli:kur
npm run canli
```

`canli:kur` bir kez çalıştırılır: `backend/.env.canli` dosyasını (rastgele oturum anahtarı ve davet kodu) oluşturur ve davet kodunu yazar. Bu dosya depoya girmez.

İnternete açmak için ikinci bir terminalde (bilgisayarda `cloudflared` kurulu olmalı):

```
cd backend
npm run canli:tunel
```

Çıkan `https://….trycloudflare.com` adresini ve davet kodunu arkadaşlarına gönder. Adres yalnızca bilgisayar ve iki komut açıkken çalışır; tünel her yeniden açıldığında adres değişir.

### Ön yüzü arka yüz olmadan açmak

Ön yüz, tarayıcı içindeki sahte sunucuyla (`frontend/js/mock-server.js`) arka yüz olmadan da tam çalışır. Depo klasöründe:

```
python -m http.server 5500 --directory frontend
```

Tarayıcıda `http://localhost:5500/?veri=sahte` adresini aç; tarayıcı bu modu hatırlar. Gerçek sunucuya dönmek için herhangi bir sayfayı `?veri=gercek` ile aç. Sahte veride demo verisine dönmek için tarayıcı konsolunda `resetMockData()` yaz.

## Klasörler

| Klasör | İçerik |
| --- | --- |
| `backend/` | Express sunucusu, veritabanı şeması, demo verisi, testler |
| `frontend/` | Ekranların (8 ana ekran, Kaydettiklerin ve Bildirimler) HTML, CSS ve JavaScript dosyaları |
| `docs/` | Ekip rehberi, API sözleşmesi, wireframe, test senaryoları, rapor |

## Dal (branch) kuralı

- `main` her zaman çalışan sürümdür; doğrudan yükleme yapılmaz.
- Herkes kendi dalında çalışır: `kisi1-kullanici`, `kisi2-gonderi`, `kisi3-arayuz`.
- İş bitince Pull Request açılır; Kişi 3 inceler ve "Squash and merge" ile birleştirir.
- Birleştirmeden sonra dal güncel `main`'den yeniden açılır.

Ayrıntılar: [docs/ekip-rehberi.md](docs/ekip-rehberi.md), 4. bölüm.
