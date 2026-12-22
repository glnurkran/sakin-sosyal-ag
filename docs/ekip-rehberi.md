# Sakin Sosyal Ağ — Ekip Başlangıç ve Entegrasyon Rehberi

12 Aralık 2026 · Kişi 3

## 1. Bu rehber ne için

Bu rehber, üç kişinin ayrı dallarda yazdığı kodun `main`'e çakışmadan ve eksiksiz birleşmesi için uyulacak kuralları tek yerde toplar. Ürün fikri ve gerekçeler proje dosyasındadır (Sakin_Sosyal_Ag_Proje_Dosyasi.pdf); burada yalnızca **nasıl yazacağımız** var: teknoloji, klasörler, isimler, API sözleşmesi ve git düzeni.

Kural basit: **bu rehberde yazan şekil, tek doğru şekildir.** Bir alan adı, adres ya da klasör burada farklı, kodda farklıysa kod düzeltilir. Rehberi değiştirmek gerekirse önce grupta konuşulur, sonra Kişi 3 rehberi günceller.

| Kişi | Alan | Sahip olduğu klasörler | Birleştirme rolü |
| --- | --- | --- | --- |
| Kişi 1 | Kullanıcı ve arkadaşlık (arka yüz) | `backend/` iskeleti, kullanıcı ve arkadaşlık dosyaları | PR açar |
| Kişi 2 | Gönderi ve etkileşim (arka yüz) | `backend/` içindeki gönderi, akış, tepki, yorum dosyaları | PR açar |
| Kişi 3 | Ön yüz, tasarım, doküman, depo | `frontend/`, `docs/`, kök dosyalar | PR'ları inceler ve birleştirir |

Okuma sırası: herkes 2, 3, 4 ve 7. bölümleri okur. Arka yüzü yazanlar 5. bölümü ve [api-sozlesmesi.md](api-sozlesmesi.md) dosyasını satır satır uygular. 8. bölüm herkesin ilk haftadaki yapılacaklar listesidir.

## 2. Teknoloji yığını ve kurulum

Proje dosyasındaki öneri esas alınmıştır: tamamı JavaScript, kurulum gerektirmeyen veritabanı, tek sunucu. Herkes **aynı ana sürümleri** kullanır; farklı sürüm, "bende çalışıyordu" hatalarının ve `package-lock.json` çakışmalarının bir numaralı sebebidir.

| Katman | Seçim | Sürüm | Not |
| --- | --- | --- | --- |
| Çalışma ortamı | Node.js | 24 LTS (24.x) | `node -v` ile kontrol; kökteki `.nvmrc` dosyasında yazar |
| Paket yöneticisi | npm | Node ile gelen | yarn/pnpm kullanılmaz, tek kilit dosyası: `package-lock.json` |
| Sunucu | Express | 4.x | `frontend/` klasörünü de aynı sunucu dağıtır, CORS gerekmez |
| Veritabanı | SQLite + `better-sqlite3` | 12.x | dosya: `backend/data/sakin.db`, depoya girmez; 11.x'in Node 24 için hazır derlemesi olmadığından 12.x kullanılır |
| Oturum | `express-session` | 1.x | çerez tabanlı oturum; JWT kullanılmaz |
| Şifre | `bcryptjs` | 2.x | saf JavaScript; Windows'ta derleme sorunu çıkarmaz (`bcrypt` değil) |
| Ortam değişkenleri | `dotenv` | 16.x | gizli bilgiler `.env` içinde |
| Test | Node'un kendi `node:test` modülü | Node 24 ile gelir | ek paket yok |
| Geliştirme sunucusu | `node --watch` | Node 24 ile gelir | nodemon gerekmez |
| Ön yüz | Düz HTML, CSS, JavaScript (ES modülleri) | — | React yok, derleme adımı yok |
| Yazı tipleri | Inter (arayüz), Lora (gönderi metni) | — | Google Fonts bağlantısıyla |
| Editör | VS Code + EditorConfig eklentisi | güncel | satır sonu ve girinti ayarlarını depodan okur |

**Bu listenin dışında paket eklenmez.** Yeni bir paket gerekiyorsa grupta söylenir, `package.json`'a yalnızca Kişi 1 ekler (bkz. 4. bölüm). İki kişinin aynı anda paket eklemesi, birleştirmede neredeyse kesin çakışma demektir.

### Herkesin bilgisayarında bir kez yapılacaklar

1. Node.js 24 LTS'yi [nodejs.org](https://nodejs.org) adresinden kur; terminalde `node -v` çıktısı `v24` ile başlamalı.
2. Git'i kur ve kimliğini ayarla: `git config --global user.name "Ad Soyad"` ve `git config --global user.email "github-e-postan"`.
3. Windows'ta satır sonu ayarı: `git config --global core.autocrlf false`. Satır sonlarını depodaki `.gitattributes` yönetir; bu ayar olmazsa dokunulmayan dosyalar bile "tamamı değişmiş" görünür.
4. GitHub davetini kabul et (Kişi 3 Collaborator olarak gönderir).
5. Depoyu OneDrive'ın eşitlemediği bir yere klonla: `cd C:\dev` ve `git clone https://github.com/glnurkran/sakin-sosyal-ag.git`. Masaüstü ve Belgeler çoğu zaman OneDrive'dadır; oraya klonlanan depo bozulabilir.
6. VS Code'a **EditorConfig for VS Code** eklentisini kur.

### Projeyi çalıştırma (iskelet birleştikten sonra)

```
cd backend
npm ci
copy .env.example .env
npm run db:reset
npm run dev
```

Tarayıcıda `http://localhost:3000` açılır. `npm install` yerine `npm ci` kullanılır: kilit dosyasına birebir uyar ve onu değiştirmez.

## 3. Klasör yapısı ve dosya sahipliği

Çakışmayı önleyen asıl kural: **her dosyanın tek sahibi vardır; başkasının dosyasını değiştirmek gerekiyorsa sahibine söylenir, o değiştirir.** Aşağıdaki ağaç, ilk haftanın sonunda depoda olacak hâlidir. Dosya adları ve yolları aynen kullanılır; yeni dosya yalnızca kendi klasörüne açılır.

```
sakin-sosyal-ag/
├─ README.md                    K3
├─ CLAUDE.md                    K3   proje kuralları (Claude Code okur)
├─ .gitignore                   K3
├─ .gitattributes               K3   satır sonu: LF
├─ .editorconfig                K3   UTF-8, 2 boşluk girinti
├─ .nvmrc                       K3   içeriği: 24
├─ .github/
│  └─ pull_request_template.md  K3
├─ docs/                        K3
│  ├─ ekip-rehberi.md           bu dosya
│  ├─ api-sozlesmesi.md         API'nin tek doğru tanımı
│  ├─ wireframe/
│  ├─ test/
│  │  ├─ kisi1-test.md          K1 yazar
│  │  └─ kisi2-test.md          K2 yazar
│  └─ rapor/
├─ backend/
│  ├─ package.json              K1   paket ekleme yalnızca K1
│  ├─ package-lock.json         K1
│  ├─ .env.example              K1
│  ├─ data/                     (depoya girmez: sakin.db)
│  ├─ src/
│  │  ├─ server.js              K1   sunucuyu başlatır
│  │  ├─ app.js                 K1   tüm router'ları baştan bağlar
│  │  ├─ config.js              K1   sabitler (7. bölüm)
│  │  ├─ db/
│  │  │  ├─ schema.sql          K1   7 tablo + reports (5. bölüm)
│  │  │  ├─ connection.js       K1
│  │  │  ├─ reset.js            K1   npm run db:reset
│  │  │  └─ seed/
│  │  │     ├─ 01-hobiler.js    K1
│  │  │     ├─ 02-kullanicilar.js K1  6 demo kullanıcı + arkadaşlıklar
│  │  │     ├─ 03-gonderi-kisi1.js K1  2 hobinin gönderileri
│  │  │     └─ 04-gonderi-kisi2.js K2  diğer 2 hobinin gönderileri
│  │  ├─ middleware/
│  │  │  ├─ auth.js             K1   requireAuth, req.user
│  │  │  └─ errors.js           K1   hata biçimi (api-sozlesmesi.md)
│  │  ├─ routes/
│  │  │  ├─ auth.routes.js      K1
│  │  │  ├─ users.routes.js     K1
│  │  │  ├─ friends.routes.js   K1
│  │  │  ├─ hobbies.routes.js   K1
│  │  │  ├─ notifications.routes.js K1
│  │  │  ├─ posts.routes.js     K2
│  │  │  ├─ feed.routes.js      K2
│  │  │  ├─ comments.routes.js  K2
│  │  │  └─ reports.routes.js   K2
│  │  ├─ services/              her dosya, aynı adlı route dosyasının sahibine aittir
│  │  └─ utils/
│  │     ├─ serialize.js        K1   ortak nesne biçimleri (user, hobby)
│  │     └─ badwords.js         K2
│  └─ tests/
│     ├─ kisi1/                 K1
│     └─ kisi2/                 K2
└─ frontend/                    K3
   ├─ index.html                giriş / kayıt
   ├─ akis.html  gonderi-yaz.html  gonderi.html
   ├─ profil.html  profil-duzenle.html  arama.html  arkadaslar.html
   ├─ css/  tokens.css  base.css  components.css
   └─ js/   api.js  mock-data.js  mock-server.js  ortak/  sayfalar/
```

Ortak noktalar ve nasıl çakışmadan yönetilecekleri:

- **`app.js`**: Kişi 1 iskelette dokuz router'ın hepsini bağlar. Kişi 2'nin dört dosyası ilk gün boş router olarak gelir; Kişi 2 `app.js`'e hiç dokunmaz, yalnızca kendi dosyalarını doldurur.
- **`schema.sql`**: tüm tablolar ilk haftada tek seferde yazılır. Kişi 2 kendi tablolarını (posts, reactions, comments, reports) iskelet PR'ında inceler ve onaylar. Sonradan değişiklik gerekirse Kişi 1 yapar.
- **`package.json` ve kilit dosyası**: yalnızca Kişi 1 değiştirir. Kilit dosyasında çakışma çıkarsa elle düzeltilmez: `main`'deki sürüm alınır, `npm install` yeniden çalıştırılır.
- **Profilin gönderileri**: `GET /api/users/:username/posts` adresi gönderi verisi döndüğü için `users.routes.js`'te değil `feed.routes.js` içinde, Kişi 2 tarafından yazılır.
- **Demo verisi**: herkes yalnızca kendi seed dosyasını yazar. Kullanıcı kimlikleri (id 1–6) `02-kullanicilar.js` içinde sabittir; Kişi 2 gönderileri bu id'lere bağlar.

Depoya asla girmeyecekler: `node_modules/`, `.env`, `backend/data/`, `*.db`, `*.sqlite`, kişisel editör ayarları (`.vscode/settings.json`).

## 4. Git iş akışı

`main` her zaman çalışan sürümdür ve ona yalnızca Pull Request (PR) ile kod girer. Her PR'ı Kişi 3 inceler ve **Squash and merge** ile birleştirir. Dallar kısa ömürlüdür: bir dal en fazla 3 gün yaşar, sonra PR açılır.

| Kişi | Dal adı |
| --- | --- |
| Kişi 1 | `kisi1-kullanici` |
| Kişi 2 | `kisi2-gonderi` |
| Kişi 3 | `kisi3-arayuz` |

### Bir işin baştan sona akışı

1. Güncel `main`'den dal aç: `git switch main`, `git pull`, `git switch -c kisi1-kullanici`.
2. Küçük adımlarla çalış ve sık commit at. Commit mesajı biçimi: `kisi1: kayıt ve giriş endpointleri`. Mesaj ne yapıldığını söyler; "düzeltme", "son hali" gibi mesaj yazılmaz.
3. Her gün başında ve PR açmadan hemen önce `main`'i kendi dalına al: `git fetch origin` ve `git merge origin/main`. Çakışma çıkarsa kendi bilgisayarında çöz, testleri çalıştır, sonra gönder.
4. Dalı gönder: `git push -u origin kisi1-kullanici`.
5. GitHub'da PR aç. Başlık commit biçimindedir; açıklamadaki kontrol listesi (9. bölüm) işaretlenir. PR en fazla yaklaşık 400 değişen satır olur; daha büyükse bölünür.
6. Kişi 3 inceler. İstenen düzeltmeleri aynı dala yeni commit olarak at; PR kendiliğinden güncellenir.
7. Kişi 3 "Squash and merge" ile birleştirir ve GitHub dalı siler.
8. **Birleştirmeden sonra dalı sıfırdan aç.** Squash, dalın geçmişini tek commit'e çevirir; eski dalda devam edilirse bir sonraki PR'da aynı değişiklikler tekrar çakışır. Komutlar: `git switch main`, `git pull`, `git branch -D kisi1-kullanici`, `git switch -c kisi1-kullanici`.

### Yasaklar

- `main`'e doğrudan `push` yok.
- `git push --force` yok (kendi dalında bile, PR açıkken).
- Başkasının dalına commit yok.
- Başkasının dosyasını "küçük bir düzeltme" için bile değiştirmek yok; sahibine yazılır.
- Kod biçimini toplu değiştirmek yok (otomatik biçimlendiriciyi tüm dosyada çalıştırmak, girinti değiştirmek). Bu tür değişiklik diğer herkesin dalıyla çakışır.

### Ortak dosyada değişiklik gerekirse

`schema.sql`, `config.js`, `app.js`, `package.json` veya API sözleşmesinde değişiklik gerekirse önce ekip grubunda yazılır. Dosyanın sahibi değişikliği **yalnızca o değişikliği içeren** küçük bir PR ile yapar. Kişi 3 bu PR'ı öncelikle birleştirir, diğerleri hemen `main`'i kendi dallarına alır. 4. haftanın sonunda API sözleşmesi donar; ondan sonra yalnızca hata düzeltmesi için değişir.

### GitHub ayarları (Kişi 3 yapar)

- Kişi 1 ve Kişi 2'yi Collaborator olarak davet et.
- Settings → General → Pull Requests: yalnızca "Allow squash merging" açık; "Automatically delete head branches" açık.
- `main` için dal koruması (PR zorunlu). Özel depolarda bu özellik GitHub'ın ücretsiz planında olmayabilir; yoksa kural ekip anlaşmasıyla uygulanır.

## 5. Veri modeli

Veritabanı proje dosyasındaki 7 tablo, şikayetler için `reports` ve kaydedilen gönderiler için `saved_posts` tablosundan oluşur. **Kodda tüm isimler İngilizce ve `snake_case`'tir** (tablo, sütun, JSON alanı); kullanıcının gördüğü metinler Türkçedir. Sabit değerler (tepki türü, arkadaşlık durumu) proje dosyasındaki gibi Türkçe ve ASCII yazılır. Bu kurala uyulmazsa aynı alan iki yerde iki farklı adla doğar ve birleştirmede sessizce kopar.

| Proje dosyasındaki ad | Koddaki ad |
| --- | --- |
| Users / ad, kullanıcı adı, e-posta, şifre, foto, tarih, son_gorulme | `users` / `name`, `username`, `email`, `password_hash`, `photo_url`, `created_at`, `last_seen_at` |
| Friendships / gönderen_id, alıcı_id, durum | `friendships` / `sender_id`, `receiver_id`, `status` |
| Posts / içerik, görsel, düzenlendi_mi | `posts` / `content`, `image_url`, `is_edited` |
| Reactions / tür | `reactions` / `type` |

### Şema (`backend/src/db/schema.sql`)

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  username      TEXT    NOT NULL UNIQUE,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  bio           TEXT    NOT NULL DEFAULT '',
  photo_url     TEXT,
  cover         TEXT    NOT NULL DEFAULT 'yaprak', -- profil kapağı deseni
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  last_seen_at  TEXT
);

CREATE TABLE hobbies (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE user_hobbies (
  user_id  INTEGER NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
  hobby_id INTEGER NOT NULL REFERENCES hobbies(id),
  PRIMARY KEY (user_id, hobby_id)
);

CREATE TABLE friendships (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT    NOT NULL DEFAULT 'bekliyor'
              CHECK (status IN ('bekliyor','kabul','red')),
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT,
  CHECK (sender_id <> receiver_id),
  UNIQUE (sender_id, receiver_id)
);

CREATE TABLE posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hobby_id   INTEGER NOT NULL REFERENCES hobbies(id),
  content    TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 500),
  image_url  TEXT,
  link_url   TEXT,   -- metindeki Spotify bağlantısı; adı ve kapağı paylaşılırken bir kez alınır
  link_title TEXT,
  link_image TEXT,
  is_edited  INTEGER NOT NULL DEFAULT 0 CHECK (is_edited IN (0,1)),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT
);
CREATE INDEX idx_posts_created ON posts (created_at DESC);
CREATE INDEX idx_posts_hobby   ON posts (hobby_id, created_at DESC);

CREATE TABLE post_images (   -- gönderi fotoğrafları, en fazla 4
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  url        TEXT    NOT NULL,
  UNIQUE (post_id, position)
);

CREATE TABLE reactions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT    NOT NULL
             CHECK (type IN ('onerdim','ilham_aldim','denemek_istiyorum')),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (post_id, user_id)
);

CREATE TABLE comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 300),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT,
  parent_id        INTEGER REFERENCES comments(id) ON DELETE CASCADE, -- yanıtsa en üstteki yorum
  reply_to_user_id INTEGER REFERENCES users(id)    ON DELETE SET NULL -- yanıtlanan kişi
);

CREATE TABLE comment_likes (
  user_id    INTEGER NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (user_id, comment_id)
);

CREATE TABLE saved_posts (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id     INTEGER REFERENCES posts(id)    ON DELETE CASCADE,
  comment_id  INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  reason      TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  CHECK ((post_id IS NULL) <> (comment_id IS NULL))
);
```

### Sabit veriler

| id | name | slug |
| --- | --- | --- |
| 1 | Kitap | `kitap` |
| 2 | Müzik | `muzik` |
| 3 | Spor | `spor` |
| 4 | Film/Dizi | `film-dizi` |

Hobi id'leri ve slug'ları değişmez; ön yüz ve demo verisi bunlara güvenir.

### Zaman ve alan kuralları

- Tüm zamanlar UTC olarak ISO 8601 biçiminde saklanır ve döner: `2026-12-12T09:30:00Z`. Yerel saate çevirmeyi ön yüz yapar.
- **Günlük sınır Türkiye saatine göre hesaplanır** (00:00'da sıfırlanır, UTC+3). Örnek sorgu: `WHERE user_id = ? AND date(created_at, '+3 hours') = date('now', '+3 hours')`.
- `username`: 3–20 karakter, harfle başlar; yalnızca küçük harf (Türkçe karakter olmadan), rakam ve `_`; kayıtta küçük harfe çevrilir. `email` da küçük harfe çevrilerek saklanır; `ad@alan.uzantı` biçiminde, Türkçe karakter ve boşluk olmadan, en fazla 254 karakter.
- `name`: 2–50 karakter; harfle başlar, yalnızca harf, boşluk, `.`, `'` ve `-`. `bio`: en fazla 160 karakter. Şifre: 8–64 karakter (en fazla 72 bayt), her karakter serbest, büyük harf ya da rakam zorunlu değil; yaygın ve kolay tahmin edilen şifreler kabul edilmez. Formdaki güç göstergesi yalnızca bilgi verir. Profil düzenlemede değişmeyen ad ve kullanıcı adı yeniden denetlenmez. Kurallar sunucuda `utils/validate.js`, ön yüzde `js/ortak/validators.js` içindedir; ikisi aynı mesajları verir.
- Her bağlantı açıldığında `PRAGMA foreign_keys = ON` çalıştırılır (`connection.js`); SQLite bunu varsayılan olarak kapalı tutar.
- Arkadaşlık tek satırdır: A→B isteği kabul edilince A ile B arkadaştır; ters yönde ikinci satır açılmaz. İstek geri çekilince veya arkadaşlıktan çıkılınca satır silinir.

## 6. API sözleşmesi

API sözleşmesi ayrı dosyadadır: **[api-sozlesmesi.md](api-sozlesmesi.md)**. Adresler, istek ve yanıt biçimleri, ortak nesneler (Post, Profile, Comment...) ve hata kodları yalnızca orada tanımlıdır. Arka yüz o dosyadaki yanıtları birebir döndürür; ön yüzün sahte verisi de aynı biçimdedir.

## 7. İş kuralları

Kurallar **sunucuda** uygulanır; ön yüz aynı kuralları yalnızca kullanıcıya erken bilgi vermek için tekrarlar. Sayısal değerler kodun içine yazılmaz, `backend/src/config.js`'ten okunur; örneğin demo için sayfa boyutu tek yerden 5'e düşürülebilir.

```js
// backend/src/config.js
export const DAILY_POST_LIMIT   = 2;
export const PAGE_SIZE          = 10;
export const MAX_POST_LENGTH    = 500;
export const MAX_COMMENT_LENGTH = 300;
export const MAX_BIO_LENGTH     = 160;
export const MIN_HOBBIES        = 1; // üst sınır yok
export const SUGGESTION_LIMIT   = 5;
export const SEARCH_LIMIT       = 20;
export const TIMEZONE_OFFSET    = '+3 hours';
```

Arka yüz ES modülü kullanır (`package.json` içinde `"type": "module"`; `import`/`export`, `require` yok). Ön yüz de aynı biçimdedir.

| Konu | Kural | Uygulayan |
| --- | --- | --- |
| Hobi seçimi | Kayıtta ve profil düzenlemede en az 1 hobi, üst sınır yok; aynı hobi iki kez seçilemez | Kişi 1 |
| Arkadaşlık isteği | Kendine istek yok; iki kişi arasında (iki yönde de) tek kayıt olur. Reddedilen isteğin göndereni aynı kişiye yeniden istek atamaz | Kişi 1 |
| Karşılıklı istek | B, kendisine istek atmış olan A'ya istek atarsa yeni kayıt açılmaz; A'nın isteği kabul edilmiş sayılır | Kişi 1 |
| Arama | Ad veya kullanıcı adında geçen, büyük/küçük harf duyarsız; sonuçta ortak hobiler | Kişi 1 |
| Öneri listesi | En az 1 ortak hobisi olan, arkadaş olmayan ve bekleyen isteği bulunmayan en fazla 5 kişi; ortak hobi sayısı çoktan aza, sonra yeniden eskiye kayıt | Kişi 1 |
| "Yeni" noktası | `requests`: gelen ve bekleyen istek varsa true. `comments`: `last_seen_at`'ten sonra başkasının, kullanıcının gönderisine yazdığı yorum varsa true. Ön yüz kendi profil sayfası ya da Bildirimler sayfası açılınca, içeriği çizdikten **sonra** `seen` çağırır. `accepted`: son bakıştan sonra kabul edilen bir isteğim varsa true. Bildirim listesi (`GET /api/notifications`) aynı kayıtlardan üretilir. Sayı dönmez, sayfa yenilenince güncellenir. Hangi gönderiye yeni yorum geldiği gönderi nesnesindeki `has_new_comments` ile bildirilir (Kişi 2) | Kişi 1, Kişi 2 |
| Günlük sınır | Toplam 2 gönderi, hobi başına değil; Türkiye saatiyle 00:00'da sıfırlanır. Silinen gönderi hakkı geri verir | Kişi 2 |
| Gönderi | 1–500 karakter (baştaki ve sondaki boşluklar silindikten sonra), tek hobi ve bu hobi kullanıcının kendi hobilerinden biri. İsteğe bağlı fotoğraf: ön yüz en uzun kenarı 1280 px JPEG'e küçültüp data URL olarak gönderir (en fazla 700 000 karakter); sunucu dosyaya yazar, `image_url` alanında `/uploads/…` yolunu saklar | Kişi 2 |
| Düzenleme | Yalnızca sahibi; `is_edited` = true, `updated_at` güncellenir, `created_at` ve sıralama değişmez | Kişi 2 |
| Akış | Arkadaşlarım: kabul edilmiş arkadaşların tüm hobilerdeki gönderileri (kendi gönderileri hariç). Hobi sekmesi: o hobideki herkesin gönderileri. Sıralama yalnızca zamana göre | Kişi 2 |
| Tepki | Her kullanıcı bir gönderiye tek tepki verir; başka tür seçmek değiştirir, aynısını seçmek ön yüzde `DELETE` ile geri alır. Arkadaşlık gerekmez. Kendi gönderisine tepki verilebilir | Kişi 2 |
| Tepki sayıları | Yalnızca gönderi sahibine döner; sıralamada kullanılmaz | Kişi 2 |
| Kimin tepki verdiği | Gönderi sahibi, gönderi detayında kimin hangi tepkiyi verdiğini görür (`GET /api/posts/:id/reactions`); başkaları hiçbir şey görmez | Kişi 2 |
| Profil fotoğrafı | Ön yüz görseli 256×256 JPEG'e küçültüp `photo_url` alanında data URL olarak gönderir; sunucu biçimi, dosya imzasını ve 300 000 karakter sınırını kontrol edip dosyaya yazar, alanda `/uploads/…` yolunu saklar. `express.json({ limit: "1mb" })` | Kişi 1 |
| Yorum | Yalnızca gönderi sahibi ve arkadaşları yorum yazar ve yorumları görür. Yorumu yazarı ya da gönderinin sahibi siler | Kişi 2 |
| Kötü kelime filtresi | Gönderi ve yorumda uygulanır; takılırsa kayıt yapılmaz, `INAPPROPRIATE_CONTENT` döner. Türkçe karakterler ve büyük/küçük harf dikkate alınır | Kişi 2 |
| Şikayet | Yalnızca kayıt edilir, içerik gizlenmez (admin paneli yok) | Kişi 2 |

### Arayüz metinleri

Metinler ekipte ortak dil olsun diye burada sabittir; ön yüz bunları aynen kullanır, arka yüz `message` alanında aynı tonu korur.

| Yer | Metin |
| --- | --- |
| Hak göstergesi | Bugün 1/2 hakkın kaldı |
| Hak doldu | Bugünkü hakların doldu, yarın görüşürüz. |
| Akış sonu (başlık, her sekmede) | Bugünlük bu kadar. |
| Akış sonu — Kitap | Kitabına dönebilirsin. |
| Akış sonu — Müzik | Kulaklığını takıp bir albümü baştan sona dinleyebilirsin. |
| Akış sonu — Spor | Ayakkabılarını giyip kısa bir yürüyüşe çıkabilirsin. |
| Akış sonu — Film/Dizi | Yarım kalan filmine dönebilirsin. |
| Akış sonu — Arkadaşlarım | Ekranı bırakıp bir arkadaşınla yüz yüze konuşabilirsin. |
| Akış notu | Algoritma yok: gönderiler yeniden eskiye sıralanır. |
| Boş arkadaş akışı | Henüz arkadaşın yok. Hobi sekmelerine göz atıp biriyle tanışabilirsin. |
| Boş istekler | Bekleyen istek yok. |
| Boş arama | Sonuç bulunamadı. |
| Yorum kapalı | Yorumlar yalnızca arkadaşlara açık. |
| Uygunsuz içerik | Bu metinde uygun olmayan bir ifade var gibi görünüyor. Düzenleyip tekrar deneyebilirsin. |

## 8. Kişi bazlı ilk adımlar

İlk hafta tek bir şeye odaklanır: **Kişi 1'in iskelet PR'ı 1. haftanın 3. gününe kadar `main`'e girer.** Kişi 2'nin işi bu iskelete bağlıdır; iskelet geciktikçe herkes gecikir. Herkes 2. bölümdeki kurulumu bitirmiş olarak başlar.

### Kişi 1 — Kullanıcı ve arkadaşlık

- [ ] Daveti kabul et, depoyu `C:\dev` altına klonla, `kisi1-kullanici` dalını aç.
- [ ] `backend/` içinde `npm init` ile `package.json` oluştur: `"type": "module"`, `"engines": { "node": ">=24" }`, betikler `dev` (`node --watch src/server.js`), `start`, `db:reset` (`node src/db/reset.js`), `test` (`node --test tests/`).
- [ ] 2. bölümdeki paketleri kur: `express`, `express-session`, `better-sqlite3`, `bcryptjs`, `dotenv`. Başka paket ekleme.
- [ ] `.env.example` yaz: `PORT=3000`, `SESSION_SECRET=degistir`, `DB_PATH=./data/sakin.db`.
- [ ] `schema.sql`'i 5. bölümden aynen oluştur, `config.js`'i 7. bölümden aynen oluştur.
- [ ] `app.js`'te dokuz router'ın hepsini bağla; Kişi 2'nin dört dosyasını boş router olarak oluştur. `frontend/` klasörünü `express.static` ile dağıt.
- [ ] `middleware/errors.js` ile API sözleşmesindeki hata biçimini, `utils/serialize.js` ile `Hobby` ve `UserSummary` biçimlerini yaz.
- [ ] `reset.js` + `01-hobiler.js` + `02-kullanicilar.js` (6 demo kullanıcı, id 1–6, aynı demo şifresi) yaz.
- [ ] İskelet PR'ını aç; Kişi 2'den şema için onay al.
- [ ] Sonra: kayıt/giriş, profil, arama, arkadaşlık, öneri, "yeni" noktası (API sözleşmesindeki Kişi 1 tablosu).

### Kişi 2 — Gönderi ve etkileşim

- [ ] Daveti kabul et, depoyu `C:\dev` altına klonla.
- [ ] Kişi 1'in iskelet PR'ında `posts`, `reactions`, `comments`, `reports` tablolarını incele; eksik veya yanlış gördüğünü PR'a yorum olarak yaz.
- [ ] İskelet birleşince `kisi2-gonderi` dalını güncel `main`'den aç ve 2. bölümdeki "Projeyi çalıştırma" adımlarını dene.
- [ ] Yalnızca kendi dosyalarında çalış: `posts.routes.js`, `feed.routes.js`, `comments.routes.js`, `reports.routes.js`, ilgili servisler, `utils/badwords.js`, `tests/kisi2/`, `04-gonderi-kisi2.js`.
- [ ] Sıra: gönderi oluştur/sil + günlük sınır → akış ve sayfalama → düzenleme → tepki → yorum → filtre ve şikayet.
- [ ] Giriş gerektiren adreslerde Kişi 1'in `requireAuth` ara katmanını kullan; oturumdaki kullanıcı `req.user.id`'dir.

### Kişi 3 — Ön yüz, tasarım, doküman, depo

- [ ] Ekip arkadaşlarını Collaborator olarak davet et, 4. bölümdeki GitHub ayarlarını yap.
- [x] Kök dosyaları ekle: `.gitattributes`, `.editorconfig`, `.nvmrc`, `.github/pull_request_template.md`, `CLAUDE.md`; README'yi düzelt, `.gitignore`'a `backend/data/` ekle, mevcut dosyaları LF'ye çevir.
- [x] Bu rehberi `docs/ekip-rehberi.md`, API sözleşmesini `docs/api-sozlesmesi.md` olarak depoya koy.
- [ ] Bu kök PR'ı Kişi 1'in iskeletinden **önce** `main`'e birleştir.
- [x] `api.js`, `mock-data.js` ve `mock-server.js`'i API sözleşmesiyle birebir aynı biçimde yaz.
- [x] Tasarım belirteçleri ve ortak bileşenler (`css/`, `stil-rehberi.html`).
- [x] Akış ekranı (`akis.html`).
- [x] Gönderi oluşturma / düzenleme (`gonderi-yaz.html`) ve Gönderi detayı (`gonderi.html`).
- [x] Giriş / Kayıt (`index.html`).
- [x] Profil (`profil.html`, çıkış dahil) ve Profil düzenleme (`profil-duzenle.html`).
- [x] Arama (`arama.html`, "Seninle aynı hobileri seçenler" dahil) ve İstekler/Arkadaşlar (`arkadaslar.html`).
- [x] Arka yüz hazır olunca `USE_MOCK = false` ile 8 ekranı gerçek API'ye karşı dene.

### Herkes

- [ ] 1. haftanın sonunda API sözleşmesini oku ve gruba "onaylıyorum" ya da itirazını yaz.
- [ ] Kendi modülünün test senaryolarını `docs/test/kisiN-test.md`'ye yaz (proje dosyasındaki test planı esas).

## 9. Birleştirme öncesi kontrol listesi

Bu liste `.github/pull_request_template.md` olarak her PR açıklamasına kendiliğinden gelir. PR'ı açan işaretler, Kişi 3 birleştirmeden önce tekrar kontrol eder. İşaretlenmemiş madde varsa PR birleştirilmez.

### PR'ı açan kişi

- [ ] Dalım güncel: `git fetch origin` ve `git merge origin/main` yaptım, çakışma kalmadı.
- [ ] Yalnızca kendi dosyalarımı değiştirdim: `git diff --name-only origin/main...HEAD` çıktısında başkasının dosyası yok.
- [ ] `npm run db:reset` ve `npm test` hatasız çalıştı.
- [ ] `npm run dev` ile sunucu açılıyor, terminalde ve tarayıcı konsolunda hata yok.
- [ ] Yanıtlar API sözleşmesindeki alan adları, durum kodları ve hata kodlarıyla birebir aynı.
- [ ] Yeni paket eklemedim (ya da Kişi 1 olarak grupta onay alındıktan sonra ekledim).
- [ ] Depoya `.env`, `*.db`, `node_modules/` veya kişisel ayar dosyası girmedi.
- [ ] Sabit sayılar kodda değil, `config.js`'ten okunuyor.
- [ ] Türkçe karakterler (ç, ğ, ı, İ, ö, ş, ü) doğru görünüyor.

### Kişi 3, birleştirirken

- [ ] GitHub "This branch has no conflicts with the base branch" diyor.
- [ ] "Files changed" sekmesinde yalnızca beklenen dosyalar var; tüm satırları değişmiş görünen dosya yok (satır sonu sorunu belirtisi).
- [ ] Dalı kendi bilgisayarımda çektim, `npm ci`, `npm run db:reset`, `npm run dev` ile çalıştırdım.
- [ ] Ön yüzü `USE_MOCK = false` ile bu dala karşı denedim; değişen ekranlarda hata yok.
- [ ] "Squash and merge" ile birleştirdim, ekibe "main güncellendi, kendi dalınıza alın" yazdım.

### Entegrasyon noktalarında (2., 4. ve 5. hafta sonu)

- [ ] Temiz bir klasöre sıfırdan klon, `npm ci`, `npm run db:reset`, `npm run dev` adımları README'deki gibi çalışıyor.
- [ ] Demo akışı baştan sona çalışıyor: kayıt ve hobi seçimi → akış sekmeleri → gönderi ve günlük hak → tepki → yorum engeli → akış sonu.
- [ ] `main` üzerinde bir etiket (tag) atıldı: `hafta2`, `hafta4`, `hafta5`. Sonradan bir şey bozulursa çalışan son hâle dönülebilir.

## 10. Karar bekleyenler

Aşağıdaki maddelerde rehber bir varsayılan seçti. 1. haftanın sonuna kadar itiraz gelmezse varsayılan kesinleşir ve rehber o şekilde kalır.

| Konu | Varsayılan | Neden bu seçildi |
| --- | --- | --- |
| Teknoloji yığını | Node.js + Express + SQLite, düz HTML/CSS/JS | Proje dosyasındaki öneri; ekip başka bir dili daha iyi biliyorsa 2. ve 3. bölümler yeniden yazılır, diğer bölümler aynı kalır |
| Oturum yöntemi | Çerezli oturum (`express-session`) | Aynı adresten dağıtılan bir uygulamada JWT'den basit |
| Görsel yükleme | Karar verildi: gönderiye isteğe bağlı tek fotoğraf; data URL olarak gönderilir, sunucuda dosya olarak saklanır | Ayrı bir yükleme adresi gerekmez; yanıtlar küçük kalır, tarayıcı dosyayı önbellekler |
| Arkadaş olmayanın yorumları görmesi | Göremez, yorum alanı yerine "Yorumlar yalnızca arkadaşlara açık." yazısı | Herkese açık hobi sekmesinde istenmeyen etkileşimi azaltır |
| Silinen gönderi ve günlük hak | Silmek hakkı geri verir | Ek sütun ve sorgu gerektirmez |
| Reddedilen istek | Gönderen aynı kişiye tekrar istek atamaz | Israrcı istekleri engeller, sakin kullanım fikrine uyar |
| Akış sonu metni | Karar verildi: başlık her sekmede "Bugünlük bu kadar.", alt cümle ve simge sekmenin hobisine göre değişir (bkz. 7. bölüm, Arayüz metinleri) | Müzik sekmesinin sonunda "Kitabına dönebilirsin" demek tutarsız görünüyordu |
