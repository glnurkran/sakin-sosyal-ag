# Sakin Sosyal Ağ — API sözleşmesi

Ön yüz arka yüzü beklemeden bu sözleşmeye göre sahte veriyle yazılır; arka yüz de **aynı adresleri, aynı alan adlarını ve aynı hata kodlarını** döndürür. Bir yanıt bu dosyadakinden farklıysa PR birleştirilmez. Değişiklik gerekirse önce ekip grubunda konuşulur; 4. haftanın sonunda sözleşme donar.

## Genel kurallar

- Tüm adresler `/api` ile başlar, gövde ve yanıt JSON'dur (`Content-Type: application/json; charset=utf-8`).
- Oturum çerezle taşınır (`express-session`). Ön yüz aynı adresten dağıtıldığı için `fetch` ek ayar istemez.
- Kayıt, giriş ve hobi listesi dışındaki tüm adresler oturum ister; oturum yoksa `401 UNAUTHORIZED` döner.
- Başarılı yanıt: `{ "data": ... }`. Boş yanıt gereken yerde `204` döner, gövde yoktur.
- Hatalı yanıt: `{ "error": { "code": "DAILY_LIMIT", "message": "Bugünkü hakların doldu, yarın görüşürüz." } }`. `message` kullanıcıya aynen gösterilebilecek yumuşak bir Türkçe cümledir.
- Sayfalı listeler `?page=1` alır ve `{ "data": { "items": [...], "page": 1, "has_more": true } }` döndürür. Sayfa boyutu `config.js`'teki `PAGE_SIZE` (10).
- Liste sıralaması her yerde `created_at DESC, id DESC`'tir; başka sıralama yoktur.
- Kullanıcı metni (gönderi, yorum, bio) sunucuda HTML olarak işlenmez; ön yüz her zaman `textContent` ile basar, `innerHTML` kullanmaz.

## Hata kodları

| HTTP | `code` | Ne zaman |
| --- | --- | --- |
| 400 | `VALIDATION` | eksik veya geçersiz alan; `error.fields` alan adı → mesaj eşleşmesi verir |
| 401 | `UNAUTHORIZED` | oturum yok |
| 401 | `INVALID_CREDENTIALS` | e-posta veya şifre yanlış |
| 403 | `FORBIDDEN` | başkasının gönderisini/yorumunu düzenleme veya silme |
| 403 | `NOT_FRIEND` | arkadaş olmayanın gönderisine yorum |
| 404 | `NOT_FOUND` | kayıt yok |
| 409 | `EMAIL_TAKEN` | e-posta kayıtlı |
| 409 | `USERNAME_TAKEN` | kullanıcı adı alınmış |
| 409 | `ALREADY_EXISTS` | aynı kişiye ikinci istek, zaten arkadaş |
| 422 | `SELF_REQUEST` | kendine arkadaşlık isteği |
| 422 | `INAPPROPRIATE_CONTENT` | kötü kelime filtresine takılan metin |
| 429 | `DAILY_LIMIT` | günlük 2 gönderi hakkı dolu |
| 429 | `TOO_MANY_REQUESTS` | aynı IP'den çok fazla hatalı giriş (15 dakikada 10) ya da kayıt denemesi (saatte 10); `Retry-After` başlığı kaç saniye beklemesi gerektiğini söyler |
| 500 | `SERVER_ERROR` | beklenmeyen hata (ayrıntı kullanıcıya gösterilmez) |

## Ortak nesneler

Her adres bu nesneleri aynı biçimde döndürür. `UserSummary` ve `Hobby` biçimleri `backend/src/utils/serialize.js`'te bir kez yazılır, iki kişi de oradan kullanır.

```
Hobby        { "id": 1, "name": "Kitap", "slug": "kitap" }

UserSummary  { "id": 3, "name": "Ayşe Yılmaz", "username": "ayse", "photo_url": null }

Me           { "id": 3, "name": "Ayşe Yılmaz", "username": "ayse", "email": "ayse@ornek.com",
               "bio": "", "photo_url": null, "cover": "yaprak", "hobbies": [Hobby] }

Profile      { "id": 3, "name": "Ayşe Yılmaz", "username": "ayse", "bio": "...", "photo_url": null, "cover": "yaprak",
               "hobbies": [Hobby], "common_hobbies": [Hobby], "friend_count": 12,
               "friendship": { "status": "yok" | "arkadas" | "istek_gonderildi" | "istek_geldi" | "kendisi",
                               "request_id": 17 | null } }

UserCard     { "user": UserSummary, "common_hobbies": [Hobby],
               "friendship": { "status": ..., "request_id": ... } }      // arama ve öneri listesi

FriendRequest { "id": 17, "user": UserSummary, "created_at": "2026-12-12T09:30:00Z" }

Post         { "id": 42, "author": UserSummary, "hobby": Hobby,
               "content": "...", "images": ["/uploads/….jpg"], "image_url": "/uploads/….jpg" | null,
               "link": { "url": "https://open.spotify.com/track/…", "title": "…", "image_url": "/uploads/….jpg" | null } | null,
               "created_at": "2026-12-12T09:30:00Z", "is_edited": false,
               "is_mine": true,
               "my_reaction": "ilham_aldim" | null,
               "reaction_counts": { "onerdim": 3, "ilham_aldim": 1, "denemek_istiyorum": 0 } | null,
               "can_comment": true,
               "has_new_comments": false,
               "is_saved": false }

Comment      { "id": 9, "author": UserSummary, "content": "...",
               "created_at": "2026-12-12T10:00:00Z", "is_edited": false, "is_mine": false,
               "parent_id": 7 | null, "reply_to": UserSummary | null,
               "liked_by_me": false, "like_count": 3 | null }

Quota        { "limit": 2, "used": 1, "left": 1 }
```

- Yanıtlar tek seviyedir: `parent_id` en üstteki yorumun id'si, `reply_to` yanıtlanan kişi. Bir yanıta yanıt verilirse yeni yorum yine en üstteki yoruma bağlanır, `reply_to` yanıtlanan yanıtın yazarı olur. `parent_id` aynı gönderinin bir yorumu değilse `VALIDATION` (`fields.parent_id`).
- `liked_by_me`: isteyen kişi bu yorumu beğendi mi. `like_count`: yalnızca yorumun sahibine sayı, başkalarına `null` (tepki sayılarıyla aynı ilke).

- `reaction_counts` **yalnızca `is_mine` true ise dolu, aksi hâlde `null`** gelir. Sayıların gizliliği sunucuda sağlanır, ön yüzde gizlemek yetmez.
- `can_comment`: gönderi sahibi ise veya sahibiyle arkadaşsa `true`.
- `is_edited`: JSON'da `true/false`; veritabanındaki 0/1 dönüştürülür.
- `images`: gönderinin fotoğrafları (en fazla 4, gösterilecek sırayla) ya da `[]`. Yüklemede her biri data URL olarak gönderilir, yanıtta `/uploads/…` yolu döner; her biri en fazla 700 000 karakter. Düzenlemede liste baştan gönderilir: kalan fotoğraflar kendi `/uploads/…` yoluyla, yenileri data URL olarak; listeden çıkan fotoğrafın dosyası silinir. Gönderi silinince dosyalar da silinir. `image_url` eski istemciler için ilk fotoğraftır; istekte tek fotoğraf olarak da kabul edilir.
- `link`: metindeki **ilk** Spotify bağlantısının kartı ya da `null`. İstemci göndermez; sunucu gönderi paylaşılırken (ya da bağlantı değişince) adı ve kapağı Spotify'dan bir kez alır, kapağı `/uploads/` altına yazar. Bilgi 4 saniyede gelmezse `null` kalır, gönderi yine paylaşılır.
- Yorum sayısı gönderi nesnesinde yoktur (bilinçli karar).
- `is_saved`: gönderiyi görüntüleyen kişi kaydettiyse `true` ("sonra okuyacağım"). Kimin kaydettiği hiç kimseye gösterilmez.
- `has_new_comments`: yalnızca `is_mine` true iken, gönderiye sahibinin `last_seen_at` zamanından sonra **başkası** yorum yazdıysa `true`; diğer her durumda `false`. Menüdeki "yeni yorum" noktasıyla aynı hesap, gönderi bazında. Ön yüz bunu kendi profilinde gönderinin üstünde küçük bir "Yeni yorum" etiketi olarak gösterir; sayı dönmez.
- `cover`: profil kapağının deseni: `yaprak` (varsayılan), `kitap`, `muzik`, `spor`, `film` ya da `sade`. Sunucu yalnızca adı saklar, deseni ön yüz çizer; listede olmayan değer `VALIDATION` (`fields.cover`).
- `photo_url`: ya `null`, ya `https://…` bağlantısı, ya da sunucuda kayıtlı bir dosyanın yolu: `"/uploads/<32 hex>.jpg"` (ya da `.png`, `.webp`). Yeni fotoğraf yüklerken ön yüz, tarayıcıda 256×256 JPEG'e küçülttüğü görseli `data:image/jpeg;base64,…` olarak gönderir; sunucu yalnızca `data:image/(jpeg|png|webp);base64,` ile başlayan ve dosya imzası türüyle tutan verileri kabul eder (en fazla 300 000 karakter), dosyaya yazar ve yanıtta yolu döndürür. Değişmeyen fotoğrafın yolu geri gönderilebilir; başkasının dosya yolu kabul edilmez. Eski fotoğraf değiştirilince ya da silinince dosyası da silinir. Bu yüzden `app.js`'te `express.json({ limit: "1mb" })` kullanılır (varsayılan 100 KB yetmez).

```
Notification { "id": "yorum-9", "type": "istek" | "kabul" | "yorum" | "yanit" | "tepki", "user": UserSummary,
               "created_at": "2026-12-12T10:00:00Z", "is_new": true,
               "post_id": 42 | null, "excerpt": "yorumun (tepkide gönderinin) ilk 80 karakteri" | null,
               "request_status": "bekliyor" | "kabul" | null,
               "reaction_type": "onerdim" | "ilham_aldim" | "denemek_istiyorum" | null }
```

- Bildirimler ayrı bir tabloda tutulmaz; var olan kayıtlardan üretilir. `istek`: bana gelen istek; bekleyen ve kabul ettiğim istekler listede kalır, durumu `request_status` alanındadır (zamanı isteğin zamanı; diğer türlerde `request_status` `null`). `kabul`: gönderdiğim ve kabul edilen istek (zamanı kabul zamanı, `updated_at`). `yorum`: başkasının benim gönderime yazdığı yorum (`post_id` ve `excerpt` dolu; bana verilen yanıtlar burada değil `yanit` olarak gelir). `yanit`: başkasının benim bir yorumuma verdiği yanıt (`post_id` ve `excerpt` dolu). `id`'deki sayı yorumun id'sidir; ön yüz `gonderi.html?id=<post_id>#comment-<id>` ile o yoruma gider. `tepki`: başkasının benim gönderime verdiği tepki; türü `reaction_type` alanında, diğer türlerde bu alan `null`. Tepki geri alınınca bildirim de kalkar.
- `is_new`: bildirim, kişinin `last_seen_at` zamanından sonraysa `true`. Ön yüz listeyi çizdikten sonra `POST /api/notifications/seen` çağırır.
- Nokta (`dot`): `comments`, son bakıştan sonra gönderilerime başkasının yorumu ya da yorumlarıma başkasının yanıtı varsa `true`. `accepted`, son bakıştan sonra kabul edilen bir isteğim varsa `true`. `reactions`, son bakıştan sonra gönderilerime başkası tepki verdiyse `true`. Üst menüdeki zil `comments`, `accepted` ya da `reactions` doğruysa nokta gösterir; bekleyen istek (`requests`) "Arkadaşlar" bağlantısındaki noktayla gösterilir.

```
ReactionEntry { "user": UserSummary, "type": "ilham_aldim", "created_at": "2026-12-12T10:00:00Z" }
```

## Adresler — Kişi 1

| Yöntem ve adres | Gövde / sorgu | Başarılı yanıt | Hatalar |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `name, username, email, password, hobby_ids` (en az 1 id, üst sınır yok), sunucuda davet kodu tanımlıysa `invite_code` | `201` Me, oturum açılır | VALIDATION, EMAIL_TAKEN, USERNAME_TAKEN, TOO_MANY_REQUESTS |
| `POST /api/auth/login` | `email, password` | `200` Me | VALIDATION, INVALID_CREDENTIALS, TOO_MANY_REQUESTS |
| `GET /api/auth/options` | — (oturum gerekmez) | `200` `{ "invite_required": false, "demo": true }`: kayıtta davet kodu gerekiyor mu, giriş ekranında demo hesap notu gösterilsin mi | — |
| `POST /api/auth/logout` | — | `204` | — |
| `GET /api/auth/me` | — | `200` Me | UNAUTHORIZED |
| `GET /api/hobbies` | — | `200` [Hobby] (oturum gerekmez) | — |
| `GET /api/users/:username` | — | `200` Profile | NOT_FOUND |
| `PATCH /api/users/me` | `name?, username?, bio?, photo_url?, cover?, hobby_ids?` (`photo_url` biçimi için yukarıdaki nota bak) | `200` Me | VALIDATION, USERNAME_TAKEN |
| `GET /api/users/search` | `?q=` (en az 2 karakter; ad veya kullanıcı adı) | `200` [UserCard], en fazla 20, kendisi hariç | VALIDATION |
| `GET /api/users/suggestions` | — | `200` [UserCard], en fazla 5, ortak hobi sayısına göre; arkadaşlar ve bekleyen istekler hariç | — |
| `GET /api/friends` | — | `200` [UserSummary], ada göre A–Z | — |
| `GET /api/friends/requests` | — | `200` [FriendRequest], gelen ve bekleyen | — |
| `POST /api/friends/requests` | `receiver_id` | `201` `{ "id": 17 }` | SELF_REQUEST, ALREADY_EXISTS, NOT_FOUND |
| `POST /api/friends/requests/:id/accept` | — | `204` | NOT_FOUND, FORBIDDEN |
| `POST /api/friends/requests/:id/reject` | — | `204` | NOT_FOUND, FORBIDDEN |
| `DELETE /api/friends/requests/:id` | — (yalnızca gönderen, geri çekme) | `204` | NOT_FOUND, FORBIDDEN |
| `DELETE /api/friends/:userId` | — (arkadaşlıktan çıkar) | `204` | NOT_FOUND |
| `GET /api/notifications/dot` | — | `200` `{ "requests": true, "comments": false, "accepted": false, "reactions": false }` | — |
| `GET /api/notifications` | — | `200` [Notification], son 30 gün, yeniden eskiye, en fazla 50; sayı dönmez | — |
| `POST /api/notifications/seen` | — (`last_seen_at` = şimdi) | `204` | — |

## Adresler — Kişi 2

| Yöntem ve adres | Gövde / sorgu | Başarılı yanıt | Hatalar |
| --- | --- | --- | --- |
| `GET /api/posts/quota` | — | `200` Quota | — |
| `POST /api/posts` | `hobby_id, content, images?` (en fazla 4) (hobi kullanıcının kendi hobilerinden biri) | `201` Post | VALIDATION, DAILY_LIMIT, INAPPROPRIATE_CONTENT |
| `GET /api/posts/:id` | — | `200` Post | NOT_FOUND |
| `PATCH /api/posts/:id` | `content?, hobby_id?, images?` (fotoğrafların yeni tam listesi, `[]` hepsini kaldırır; hobi kullanıcının kendi hobilerinden biri ya da gönderinin şimdiki hobisi) | `200` Post; bir şey değiştiyse `is_edited` true olur | VALIDATION, FORBIDDEN, NOT_FOUND, INAPPROPRIATE_CONTENT |
| `DELETE /api/posts/:id` | — | `204` | FORBIDDEN, NOT_FOUND |
| `GET /api/feed/friends` | `?page=` | `200` sayfalı [Post], yalnızca arkadaşların gönderileri | — |
| `GET /api/feed/hobby/:slug` | `?page=` | `200` sayfalı [Post], o hobideki herkesin gönderileri (kendisininki dahil) | NOT_FOUND |
| `GET /api/users/:username/posts` | `?page=` | `200` sayfalı [Post] (`feed.routes.js` içinde) | NOT_FOUND |
| `PUT /api/posts/:id/reaction` | `type` | `200` `{ "my_reaction": "onerdim" }` (varsa değiştirir) | VALIDATION, NOT_FOUND |
| `DELETE /api/posts/:id/reaction` | — | `204` | NOT_FOUND |
| `GET /api/posts/:id/reactions` | — (yalnızca gönderinin sahibi) | `200` [ReactionEntry], yeniden eskiye | FORBIDDEN, NOT_FOUND |
| `PUT /api/posts/:id/save` | — (gönderiyi kaydeder; zaten kayıtlıysa değişmez) | `200` `{ "is_saved": true }` | NOT_FOUND |
| `DELETE /api/posts/:id/save` | — (kaydedilenlerden çıkarır) | `204` | NOT_FOUND |
| `GET /api/saved` | `?page=` | `200` sayfalı [Post], yalnızca kendi kaydettiklerim; **kaydetme zamanına göre** yeniden eskiye | — |
| `GET /api/to-try` | `?page=` | `200` sayfalı [Post], yalnızca kendi "Denemek istiyorum" dediklerim; **tepki zamanına göre** yeniden eskiye | — |
| `GET /api/posts/:id/comments` | — | `200` [Comment], eskiden yeniye; `can_comment` false ise boş liste | NOT_FOUND |
| `POST /api/posts/:id/comments` | `content` (1–300), isteğe bağlı `parent_id` (yanıt) | `201` Comment | VALIDATION, NOT_FRIEND, INAPPROPRIATE_CONTENT |
| `PATCH /api/comments/:id` | `content` (1–300; yalnızca yorumun sahibi, gönderiyi hâlâ görebiliyorsa) | `200` Comment; metin değiştiyse `is_edited` true olur | VALIDATION, FORBIDDEN, NOT_FRIEND, NOT_FOUND, INAPPROPRIATE_CONTENT |
| `DELETE /api/comments/:id` | — (yorumun yazarı ya da gönderinin sahibi; en üstteki yorum silinince yanıtları da silinir) | `204` | FORBIDDEN, NOT_FOUND |
| `PUT /api/comments/:id/like` | — (yorumları görebilen herkes; tekrar basmak bir şey değiştirmez) | `200` Comment | NOT_FRIEND, NOT_FOUND |
| `DELETE /api/comments/:id/like` | — | `200` Comment | NOT_FRIEND, NOT_FOUND |
| `POST /api/reports` | `post_id` veya `comment_id`, `reason?` | `201` `{ "id": 5 }` | VALIDATION, NOT_FOUND |

## Ön yüz tarafı (Kişi 3)

Tüm istekler `frontend/js/api.js` üzerinden geçer; her adres için tek bir fonksiyon vardır (örnek: `api.createPost({ hobby_id, content })`). Varsayılan olarak istekler gerçek arka yüze gider (`USE_MOCK = false`). Sayfa `?veri=sahte` ile açılırsa `USE_MOCK` true olur ve istekler tarayıcı içindeki sahte sunucuya (`mock-server.js`) gider; sahte sunucu bu dosyadaki kuralları ve hata kodlarını aynen uygular, demo verisini `mock-data.js`'ten alır. `?veri=gercek` gerçek sunucuya döndürür; sayfa kodu değişmez. Sahte veri bu dosyadaki biçimlerle birebir aynıdır; bu yüzden örnek yanıtlar için `mock-data.js` de referans olarak okunabilir.
