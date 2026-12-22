/*
  Sakin Sosyal Ağ — sahte sunucu
  docs/api-sozlesmesi.md'deki her adresi tarayıcı içinde taklit eder:
  aynı yanıt biçimleri, aynı hata kodları, aynı iş kuralları.
  Veri localStorage'da tutulur; sayfa yenilense de paylaşımlar kaybolmaz.
  Demo verisine dönmek için tarayıcı konsolunda: resetMockData()

  Bu dosya yalnızca USE_MOCK = true iken (api.js) kullanılır.
  Arka yüz hazır olduğunda silinmez; arka yüz yokken demo yapmak için kalır.
*/

import { createSeedData } from "./mock-data.js";
import { COVERS } from "./ortak/covers.js";
import { checkEmail, checkName, checkPassword, checkUsername } from "./ortak/validators.js";

const STORAGE_KEY = "sakin-mock-v1";
const SESSION_KEY = "sakin-mock-session";

// backend/src/config.js ile aynı değerler
const CONFIG = {
  DAILY_POST_LIMIT: 2,
  PAGE_SIZE: 10,
  MAX_POST_LENGTH: 500,
  MAX_COMMENT_LENGTH: 300,
  MAX_BIO_LENGTH: 160,
  MIN_HOBBIES: 1,
  SUGGESTION_LIMIT: 5,
  SEARCH_LIMIT: 20,
  TIMEZONE_OFFSET_HOURS: 3,
  MAX_PHOTO_CHARS: 300000, // ~220 KB görsel; 256×256 JPEG genelde 15–40 KB tutar
  MAX_POST_IMAGE_CHARS: 700000, // gönderi fotoğrafı: en uzun kenarı 1280 px JPEG
};

// Örnek kötü kelime listesi; gerçeği Kişi 2'nin utils/badwords.js dosyasındadır.
const BAD_WORDS = ["aptal", "salak", "gerizekalı"];

const REACTION_TYPES = ["onerdim", "ilham_aldim", "denemek_istiyorum"];
const NETWORK_DELAY_MS = 120;

/* Durum ------------------------------------------------------------------ */

let db = loadDb();

/*
  Şifreler: sahte sunucu şifreyi düz metin olarak saklamaz, yalnızca SHA-256 özetini saklar.
  (Gerçek arka yüzde Kişi 1 bunu bcryptjs ile yapar; burada amaç demoda F12 ile şifrelerin görünmemesi.)
  Demo verisi ilk kez yüklendiğinde düz şifreler bir kez özete çevrilir.
*/
async function hashPassword(email, password) {
  const data = new TextEncoder().encode(`sakin-demo:${String(email).toLocaleLowerCase("tr-TR")}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function ensurePasswordsHashed() {
  let changed = false;
  for (const user of db.users) {
    if (user.password !== undefined) {
      user.password_hash = await hashPassword(user.email, user.password);
      delete user.password;
      changed = true;
    }
  }
  if (changed) saveDb();
}

function loadDb() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const stored = JSON.parse(saved);
      stored.saved_posts ??= []; // sonradan eklenen tablolar: eski kayıtlarda yok
      stored.comment_likes ??= [];
      return stored;
    }
  } catch {
    /* bozuk kayıt: demo verisiyle yeniden başla */
  }
  const fresh = createSeedData();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
  return fresh;
}

function saveDb() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetMockData() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(SESSION_KEY);
  db = loadDb();
}

// Oturum: gerçek arka yüzdeki çerezin yerine, giriş yapan kullanıcının id'si saklanır
function getSessionUserId() {
  const raw = localStorage.getItem(SESSION_KEY);
  return raw ? Number(raw) : null;
}

function setSessionUserId(id) {
  if (id === null) localStorage.removeItem(SESSION_KEY);
  else localStorage.setItem(SESSION_KEY, String(id));
}

/* Yardımcılar -------------------------------------------------------------- */

class MockError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
const nextId = (rows) => rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;
const lower = (s) => String(s ?? "").toLocaleLowerCase("tr-TR");

/** Türkiye saatine göre gün: "2026-12-13" */
function turkeyDay(iso) {
  const shifted = new Date(new Date(iso).getTime() + CONFIG.TIMEZONE_OFFSET_HOURS * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}

const byNewest = (a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.id - a.id);

function validation(fields) {
  const first = Object.values(fields)[0];
  return new MockError(400, "VALIDATION", first, fields);
}

const notFound = (what = "Aradığın şey bulunamadı.") => new MockError(404, "NOT_FOUND", what);
const forbidden = () => new MockError(403, "FORBIDDEN", "Bu işlem için iznin yok.");

function containsBadWord(text) {
  const t = lower(text);
  return BAD_WORDS.some((w) => t.includes(w));
}

function assertClean(text) {
  if (containsBadWord(text)) {
    throw new MockError(422, "INAPPROPRIATE_CONTENT", "Bu metinde uygun olmayan bir ifade var gibi görünüyor. Düzenleyip tekrar deneyebilirsin.");
  }
}

function paginate(rows, query) {
  const page = Math.max(1, parseInt(query.get("page") ?? "1", 10) || 1);
  const start = (page - 1) * CONFIG.PAGE_SIZE;
  return {
    items: rows.slice(start, start + CONFIG.PAGE_SIZE),
    page,
    has_more: rows.length > start + CONFIG.PAGE_SIZE,
  };
}

/* Bulma ve ilişki --------------------------------------------------------- */

const findUser = (id) => db.users.find((u) => u.id === id);
const findUserByUsername = (username) => db.users.find((u) => u.username === lower(username));
const findHobby = (id) => db.hobbies.find((h) => h.id === id);
const findPost = (id) => db.posts.find((p) => p.id === id);
const hobbyIdsOf = (userId) => db.user_hobbies.filter((uh) => uh.user_id === userId).map((uh) => uh.hobby_id);

function friendshipBetween(a, b) {
  return db.friendships.find(
    (f) => (f.sender_id === a && f.receiver_id === b) || (f.sender_id === b && f.receiver_id === a),
  );
}

function areFriends(a, b) {
  const f = friendshipBetween(a, b);
  return Boolean(f && f.status === "kabul");
}

function friendIdsOf(userId) {
  return db.friendships
    .filter((f) => f.status === "kabul" && (f.sender_id === userId || f.receiver_id === userId))
    .map((f) => (f.sender_id === userId ? f.receiver_id : f.sender_id));
}

function friendshipFor(meId, otherId) {
  if (meId === otherId) return { status: "kendisi", request_id: null };
  const f = friendshipBetween(meId, otherId);
  if (!f) return { status: "yok", request_id: null };
  if (f.status === "kabul") return { status: "arkadas", request_id: null };
  if (f.status === "bekliyor") {
    return f.sender_id === meId
      ? { status: "istek_gonderildi", request_id: f.id }
      : { status: "istek_geldi", request_id: f.id };
  }
  // Reddedilmiş: gönderen tekrar istek atamaz, karşı taraf için "yok" görünür
  return f.sender_id === meId ? { status: "istek_gonderildi", request_id: null } : { status: "yok", request_id: null };
}

/* Biçimlendirme: api-sozlesmesi.md "Ortak nesneler" -------------------------- */

const serializeHobby = (h) => ({ id: h.id, name: h.name, slug: h.slug });
const hobbiesOf = (userId) => hobbyIdsOf(userId).sort((a, b) => a - b).map((id) => serializeHobby(findHobby(id)));

const serializeUserSummary = (u) => ({ id: u.id, name: u.name, username: u.username, photo_url: u.photo_url });

const serializeMe = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  email: u.email,
  bio: u.bio,
  photo_url: u.photo_url,
  cover: u.cover ?? "yaprak",
  hobbies: hobbiesOf(u.id),
});

function commonHobbies(meId, otherId) {
  const mine = hobbyIdsOf(meId);
  return hobbiesOf(otherId).filter((h) => mine.includes(h.id));
}

const serializeProfile = (u, meId) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  bio: u.bio,
  photo_url: u.photo_url,
  cover: u.cover ?? "yaprak",
  hobbies: hobbiesOf(u.id),
  common_hobbies: u.id === meId ? [] : commonHobbies(meId, u.id),
  friend_count: friendIdsOf(u.id).length,
  friendship: friendshipFor(meId, u.id),
});

const serializeUserCard = (u, meId) => ({
  user: serializeUserSummary(u),
  common_hobbies: commonHobbies(meId, u.id),
  friendship: friendshipFor(meId, u.id),
});

function canComment(post, meId) {
  return post.user_id === meId || areFriends(post.user_id, meId);
}

// Gönderiye, sahibinin son "görüldü" zamanından sonra başkası yorum yazdı mı? ("yeni yorum" noktasıyla aynı hesap)
function hasNewComments(post, ownerId) {
  const lastSeen = findUser(ownerId)?.last_seen_at;
  return db.comments.some((c) => c.post_id === post.id && c.user_id !== ownerId && (!lastSeen || c.created_at > lastSeen));
}

function serializePost(p, meId) {
  const isMine = p.user_id === meId;
  const reactions = db.reactions.filter((r) => r.post_id === p.id);
  let reactionCounts = null;
  if (isMine) {
    reactionCounts = { onerdim: 0, ilham_aldim: 0, denemek_istiyorum: 0 };
    reactions.forEach((r) => { reactionCounts[r.type] += 1; });
  }
  return {
    id: p.id,
    author: serializeUserSummary(findUser(p.user_id)),
    hobby: serializeHobby(findHobby(p.hobby_id)),
    content: p.content,
    images: p.images ?? (p.image_url ? [p.image_url] : []),
    image_url: (p.images ?? [])[0] ?? p.image_url ?? null,
    link: null, // sahte sunucu internete çıkmaz; Spotify bağlantısı yalnızca tıklanabilir görünür
    created_at: p.created_at,
    is_edited: Boolean(p.is_edited),
    is_mine: isMine,
    my_reaction: reactions.find((r) => r.user_id === meId)?.type ?? null,
    reaction_counts: reactionCounts,
    can_comment: canComment(p, meId),
    has_new_comments: isMine ? hasNewComments(p, meId) : false,
    is_saved: db.saved_posts.some((s) => s.post_id === p.id && s.user_id === meId),
  };
}

const serializeComment = (c, meId) => {
  const likes = db.comment_likes.filter((l) => l.comment_id === c.id);
  const replyTo = c.reply_to_user_id ? findUser(c.reply_to_user_id) : null;
  return {
    id: c.id,
    author: serializeUserSummary(findUser(c.user_id)),
    content: c.content,
    created_at: c.created_at,
    is_edited: Boolean(c.updated_at),
    is_mine: c.user_id === meId,
    parent_id: c.parent_id ?? null,
    reply_to: replyTo ? serializeUserSummary(replyTo) : null,
    liked_by_me: likes.some((l) => l.user_id === meId),
    like_count: c.user_id === meId ? likes.length : null,
  };
};

/* Doğrulama --------------------------------------------------------------- */

function checkHobbyIds(hobbyIds) {
  if (!Array.isArray(hobbyIds)) return "Hobilerini seçmelisin.";
  const unique = [...new Set(hobbyIds.map(Number))];
  if (unique.length !== hobbyIds.length) return "Aynı hobiyi iki kez seçemezsin.";
  if (unique.length < CONFIG.MIN_HOBBIES) return `En az ${CONFIG.MIN_HOBBIES} hobi seçmelisin.`;
  if (!unique.every((id) => findHobby(id))) return "Geçersiz bir hobi seçildi.";
  return null;
}

function quotaFor(meId) {
  const today = turkeyDay(nowIso());
  const used = db.posts.filter((p) => p.user_id === meId && turkeyDay(p.created_at) === today).length;
  return { limit: CONFIG.DAILY_POST_LIMIT, used, left: Math.max(0, CONFIG.DAILY_POST_LIMIT - used) };
}

/* Adresler: Kişi 1 --------------------------------------------------------- */

const routes = [];
const route = (method, pattern, handler, { auth = true } = {}) => {
  const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`);
  routes.push({ method, regex, handler, auth });
};

route("POST", "/api/auth/register", async ({ body }) => {
  const fields = {};
  const username = lower(body.username).trim();
  const email = lower(body.email).trim();
  const nameError = checkName(body.name);
  if (nameError) fields.name = nameError;
  const usernameError = checkUsername(username);
  if (usernameError) fields.username = usernameError;
  const emailError = checkEmail(email);
  if (emailError) fields.email = emailError;
  const passwordError = checkPassword(body.password);
  if (passwordError) fields.password = passwordError;
  const hobbyError = checkHobbyIds(body.hobby_ids);
  if (hobbyError) fields.hobby_ids = hobbyError;
  if (Object.keys(fields).length) throw validation(fields);
  if (db.users.some((u) => u.email === email)) throw new MockError(409, "EMAIL_TAKEN", "Bu e-posta ile zaten bir hesap var.");
  if (db.users.some((u) => u.username === username)) throw new MockError(409, "USERNAME_TAKEN", "Bu kullanıcı adı alınmış, başka bir tane deneyebilirsin.");

  const user = {
    id: nextId(db.users),
    name: body.name.trim(),
    username,
    email,
    password_hash: await hashPassword(email, body.password),
    bio: "",
    photo_url: null,
    created_at: nowIso(),
    last_seen_at: null,
  };
  db.users.push(user);
  body.hobby_ids.map(Number).forEach((hobby_id) => db.user_hobbies.push({ user_id: user.id, hobby_id }));
  saveDb();
  setSessionUserId(user.id);
  return { status: 201, data: serializeMe(user) };
}, { auth: false });

route("POST", "/api/auth/login", async ({ body }) => {
  const email = lower(body.email).trim();
  if (!email || !body.password) throw validation({ email: "E-posta ve şifreni yazmalısın." });
  const hash = await hashPassword(email, body.password);
  const user = db.users.find((u) => u.email === email && u.password_hash === hash);
  if (!user) throw new MockError(401, "INVALID_CREDENTIALS", "E-posta ya da şifre hatalı.");
  setSessionUserId(user.id);
  return { status: 200, data: serializeMe(user) };
}, { auth: false });

route("POST", "/api/auth/logout", () => {
  setSessionUserId(null);
  return { status: 204 };
}, { auth: false });

route("GET", "/api/auth/me", ({ me }) => ({ status: 200, data: serializeMe(me) }));

// Sahte veride davet kodu yok, demo hesapları var
route("GET", "/api/auth/options", () => ({ status: 200, data: { invite_required: false, demo: true } }), { auth: false });

route("GET", "/api/hobbies", () => ({ status: 200, data: db.hobbies.map(serializeHobby) }), { auth: false });

route("GET", "/api/users/search", ({ me, query }) => {
  const q = lower(query.get("q") ?? "").trim();
  if (q.length < 2) throw validation({ q: "Aramak için en az 2 harf yazmalısın." });
  const results = db.users
    .filter((u) => u.id !== me.id && (lower(u.name).includes(q) || u.username.includes(q)))
    .slice(0, CONFIG.SEARCH_LIMIT)
    .map((u) => serializeUserCard(u, me.id));
  return { status: 200, data: results };
});

route("GET", "/api/users/suggestions", ({ me }) => {
  const results = db.users
    .filter((u) => u.id !== me.id && !friendshipBetween(me.id, u.id))
    .map((u) => ({ u, common: commonHobbies(me.id, u.id).length }))
    .filter(({ common }) => common > 0)
    .sort((a, b) => b.common - a.common || byNewest(a.u, b.u))
    .slice(0, CONFIG.SUGGESTION_LIMIT)
    .map(({ u }) => serializeUserCard(u, me.id));
  return { status: 200, data: results };
});

route("PATCH", "/api/users/me", ({ me, body }) => {
  const fields = {};
  // Değişmeyen ad ve kullanıcı adı yeniden denetlenmez (sunucudaki gibi)
  if (body.name !== undefined && String(body.name).trim() !== me.name) {
    const e = checkName(body.name);
    if (e) fields.name = e;
  }
  let username;
  if (body.username !== undefined) {
    username = lower(body.username).trim();
    const e = username === me.username ? null : checkUsername(username);
    if (e) fields.username = e;
  }
  if (body.bio !== undefined && String(body.bio).length > CONFIG.MAX_BIO_LENGTH) fields.bio = "Hakkında yazısı en fazla 160 karakter olabilir.";
  if (body.cover !== undefined && !COVERS.some((c) => c.key === body.cover)) fields.cover = "Bu kapak kullanılamıyor. Listeden birini seçebilirsin.";
  if (body.photo_url) {
    const photo = String(body.photo_url);
    const isDataUrl = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo);
    const isLink = /^https?:\/\/\S+$/i.test(photo);
    if (!isDataUrl && !isLink) fields.photo_url = "Bu fotoğraf kaydedilemedi. Başka bir görsel seçebilirsin.";
    else if (photo.length > CONFIG.MAX_PHOTO_CHARS) fields.photo_url = "Fotoğraf çok büyük. Daha küçük bir görsel seçebilirsin.";
  }
  if (body.hobby_ids !== undefined) {
    const e = checkHobbyIds(body.hobby_ids);
    if (e) fields.hobby_ids = e;
  }
  if (Object.keys(fields).length) throw validation(fields);
  if (username && username !== me.username && db.users.some((u) => u.username === username)) {
    throw new MockError(409, "USERNAME_TAKEN", "Bu kullanıcı adı alınmış, başka bir tane deneyebilirsin.");
  }
  if (body.name !== undefined) me.name = body.name.trim();
  if (username) me.username = username;
  if (body.bio !== undefined) me.bio = String(body.bio).trim();
  if (body.cover !== undefined) me.cover = body.cover;
  if (body.photo_url !== undefined) me.photo_url = body.photo_url || null;
  if (body.hobby_ids !== undefined) {
    db.user_hobbies = db.user_hobbies.filter((uh) => uh.user_id !== me.id);
    body.hobby_ids.map(Number).forEach((hobby_id) => db.user_hobbies.push({ user_id: me.id, hobby_id }));
  }
  saveDb();
  return { status: 200, data: serializeMe(me) };
});

route("GET", "/api/users/:username/posts", ({ me, params, query }) => {
  const user = findUserByUsername(params.username);
  if (!user) throw notFound("Bu kullanıcı bulunamadı.");
  const rows = db.posts.filter((p) => p.user_id === user.id).sort(byNewest);
  const page = paginate(rows, query);
  return { status: 200, data: { ...page, items: page.items.map((p) => serializePost(p, me.id)) } };
});

route("GET", "/api/users/:username", ({ me, params }) => {
  const user = findUserByUsername(params.username);
  if (!user) throw notFound("Bu kullanıcı bulunamadı.");
  return { status: 200, data: serializeProfile(user, me.id) };
});

route("GET", "/api/friends", ({ me }) => {
  const friends = friendIdsOf(me.id)
    .map(findUser)
    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
    .map(serializeUserSummary);
  return { status: 200, data: friends };
});

route("GET", "/api/friends/requests", ({ me }) => {
  const requests = db.friendships
    .filter((f) => f.receiver_id === me.id && f.status === "bekliyor")
    .sort(byNewest)
    .map((f) => ({ id: f.id, user: serializeUserSummary(findUser(f.sender_id)), created_at: f.created_at }));
  return { status: 200, data: requests };
});

route("POST", "/api/friends/requests", ({ me, body }) => {
  const receiverId = Number(body.receiver_id);
  if (receiverId === me.id) throw new MockError(422, "SELF_REQUEST", "Kendine arkadaşlık isteği gönderemezsin.");
  const receiver = findUser(receiverId);
  if (!receiver) throw notFound("Bu kullanıcı bulunamadı.");
  const existing = friendshipBetween(me.id, receiverId);
  if (existing) {
    // Karşı taraf zaten istek göndermişse: o istek kabul edilmiş sayılır
    if (existing.sender_id === receiverId && existing.status === "bekliyor") {
      existing.status = "kabul";
      existing.updated_at = nowIso();
      saveDb();
      return { status: 201, data: { id: existing.id } };
    }
    // Daha önce benim reddettiğim kişiye ben istek gönderiyorsam eski kayıt kalkar
    if (existing.sender_id === receiverId && existing.status === "red") {
      db.friendships = db.friendships.filter((f) => f !== existing);
    } else {
      throw new MockError(409, "ALREADY_EXISTS", existing.status === "kabul" ? "Zaten arkadaşsınız." : "Bu kişiye daha önce istek gönderdin.");
    }
  }
  const request = { id: nextId(db.friendships), sender_id: me.id, receiver_id: receiverId, status: "bekliyor", created_at: nowIso(), updated_at: null };
  db.friendships.push(request);
  saveDb();
  return { status: 201, data: { id: request.id } };
});

function respondToRequest(me, id, status) {
  const f = db.friendships.find((x) => x.id === Number(id));
  if (!f || f.status !== "bekliyor") throw notFound("Bu istek bulunamadı.");
  if (f.receiver_id !== me.id) throw forbidden();
  f.status = status;
  f.updated_at = nowIso();
  saveDb();
  return { status: 204 };
}

route("POST", "/api/friends/requests/:id/accept", ({ me, params }) => respondToRequest(me, params.id, "kabul"));
route("POST", "/api/friends/requests/:id/reject", ({ me, params }) => respondToRequest(me, params.id, "red"));

route("DELETE", "/api/friends/requests/:id", ({ me, params }) => {
  const f = db.friendships.find((x) => x.id === Number(params.id));
  if (!f || f.status !== "bekliyor") throw notFound("Bu istek bulunamadı.");
  if (f.sender_id !== me.id) throw forbidden();
  db.friendships = db.friendships.filter((x) => x !== f);
  saveDb();
  return { status: 204 };
});

route("DELETE", "/api/friends/:userId", ({ me, params }) => {
  const f = friendshipBetween(me.id, Number(params.userId));
  if (!f || f.status !== "kabul") throw notFound("Bu kişiyle arkadaş değilsiniz.");
  db.friendships = db.friendships.filter((x) => x !== f);
  saveDb();
  return { status: 204 };
});

route("GET", "/api/notifications/dot", ({ me }) => {
  const requests = db.friendships.some((f) => f.receiver_id === me.id && f.status === "bekliyor");
  const myPostIds = new Set(db.posts.filter((p) => p.user_id === me.id).map((p) => p.id));
  const comments = db.comments.some(
    (c) => (myPostIds.has(c.post_id) || c.reply_to_user_id === me.id) && c.user_id !== me.id
      && (!me.last_seen_at || c.created_at > me.last_seen_at),
  );
  const accepted = db.friendships.some(
    (f) => f.sender_id === me.id && f.status === "kabul" && f.updated_at && (!me.last_seen_at || f.updated_at > me.last_seen_at),
  );
  const reactions = db.reactions.some(
    (r) => myPostIds.has(r.post_id) && r.user_id !== me.id && (!me.last_seen_at || r.created_at > me.last_seen_at),
  );
  return { status: 200, data: { requests, comments, accepted, reactions } };
});

// Bildirimler: gelen istekler, kabul edilen isteklerim, gönderilerime yazılan yorumlar, yorumlarıma yanıtlar (son 30 gün, en fazla 50)
route("GET", "/api/notifications", ({ me }) => {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const isNew = (at) => !me.last_seen_at || at > me.last_seen_at;
  const myPostIds = new Set(db.posts.filter((p) => p.user_id === me.id).map((p) => p.id));
  const items = [
    ...db.friendships
      .filter((f) => f.receiver_id === me.id && (f.status === "bekliyor" || f.status === "kabul"))
      .map((f) => ({ type: "istek", ref: f.id, at: f.created_at, userId: f.sender_id, post_id: null, excerpt: null, request_status: f.status })),
    ...db.friendships
      .filter((f) => f.sender_id === me.id && f.status === "kabul" && f.updated_at)
      .map((f) => ({ type: "kabul", ref: f.id, at: f.updated_at, userId: f.receiver_id, post_id: null, excerpt: null })),
    ...db.comments
      .filter((c) => myPostIds.has(c.post_id) && c.user_id !== me.id && c.reply_to_user_id !== me.id)
      .map((c) => ({ type: "yorum", ref: c.id, at: c.created_at, userId: c.user_id, post_id: c.post_id, excerpt: c.content.slice(0, 80) })),
    ...db.comments
      .filter((c) => c.reply_to_user_id === me.id && c.user_id !== me.id)
      .map((c) => ({ type: "yanit", ref: c.id, at: c.created_at, userId: c.user_id, post_id: c.post_id, excerpt: c.content.slice(0, 80) })),
    ...db.reactions
      .filter((r) => myPostIds.has(r.post_id) && r.user_id !== me.id)
      .map((r) => ({ type: "tepki", ref: r.id, at: r.created_at, userId: r.user_id, post_id: r.post_id, excerpt: findPost(r.post_id).content.slice(0, 80), reaction_type: r.type })),
  ]
    .filter((n) => n.at >= since)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.ref - a.ref))
    .slice(0, 50)
    .map((n) => ({
      id: `${n.type}-${n.ref}`,
      type: n.type,
      user: serializeUserSummary(findUser(n.userId)),
      created_at: n.at,
      is_new: isNew(n.at),
      post_id: n.post_id,
      excerpt: n.excerpt,
      request_status: n.request_status ?? null,
      reaction_type: n.reaction_type ?? null,
    }));
  return { status: 200, data: items };
});

route("POST", "/api/notifications/seen", ({ me }) => {
  me.last_seen_at = nowIso();
  saveDb();
  return { status: 204 };
});

/* Adresler: Kişi 2 --------------------------------------------------------- */

route("GET", "/api/posts/quota", ({ me }) => ({ status: 200, data: quotaFor(me.id) }));

function checkPostFields(me, body, { partial, currentHobby = null }) {
  const fields = {};
  let content;
  if (!partial || body.content !== undefined) {
    content = String(body.content ?? "").trim();
    if (content.length < 1) fields.content = "Paylaşmak için bir şeyler yazmalısın.";
    else if (content.length > CONFIG.MAX_POST_LENGTH) fields.content = "Gönderi en fazla 500 karakter olabilir.";
  }
  let hobbyId;
  if (!partial || body.hobby_id !== undefined) {
    hobbyId = Number(body.hobby_id);
    if (hobbyId !== currentHobby && !hobbyIdsOf(me.id).includes(hobbyId)) fields.hobby_id = "Gönderi için kendi hobilerinden birini seçmelisin.";
  }
  // Fotoğraflar: images listesi (en fazla 4) ya da eski tek image_url
  let images;
  const list = body.images !== undefined ? body.images : body.image_url !== undefined ? (body.image_url ? [body.image_url] : []) : undefined;
  if (list !== undefined) {
    const key = body.images !== undefined ? "images" : "image_url";
    if (!Array.isArray(list) || list.length > 4) fields[key] = "Bir gönderiye en fazla 4 fotoğraf ekleyebilirsin.";
    else if (list.some((image) => !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) && !/^https?:\/\/\S+$/i.test(image))) {
      fields[key] = "Bu fotoğraf kaydedilemedi. Başka bir görsel seçebilirsin.";
    } else if (list.some((image) => image.length > CONFIG.MAX_POST_IMAGE_CHARS)) {
      fields[key] = "Fotoğraf çok büyük. Daha küçük bir görsel seçebilirsin.";
    } else {
      images = list;
    }
  }
  if (Object.keys(fields).length) throw validation(fields);
  if (content !== undefined) assertClean(content);
  return { content, hobbyId, images };
}

route("POST", "/api/posts", ({ me, body }) => {
  const { content, hobbyId, images } = checkPostFields(me, body, { partial: false });
  if (quotaFor(me.id).left === 0) throw new MockError(429, "DAILY_LIMIT", "Bugünkü hakların doldu, yarın görüşürüz.");
  const post = {
    id: nextId(db.posts),
    user_id: me.id,
    hobby_id: hobbyId,
    content,
    images: images ?? [],
    is_edited: false,
    created_at: nowIso(),
    updated_at: null,
  };
  db.posts.push(post);
  saveDb();
  return { status: 201, data: serializePost(post, me.id) };
});

route("GET", "/api/posts/:id", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  return { status: 200, data: serializePost(post, me.id) };
});

route("PATCH", "/api/posts/:id", ({ me, params, body }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (post.user_id !== me.id) throw forbidden();
  const { content, hobbyId, images } = checkPostFields(me, body, { partial: true, currentHobby: post.hobby_id });
  // Aynı içerikle kaydetmek gönderiyi "düzenlendi" yapmaz
  const changed = (content !== undefined && content !== post.content)
    || (hobbyId !== undefined && hobbyId !== post.hobby_id)
    || (images !== undefined && JSON.stringify(images) !== JSON.stringify(post.images ?? (post.image_url ? [post.image_url] : [])));
  if (changed) {
    if (content !== undefined) post.content = content;
    if (hobbyId !== undefined) post.hobby_id = hobbyId;
    if (images !== undefined) { post.images = images; post.image_url = null; }
    post.is_edited = true;
    post.updated_at = nowIso();
    saveDb();
  }
  return { status: 200, data: serializePost(post, me.id) };
});

route("DELETE", "/api/posts/:id", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (post.user_id !== me.id) throw forbidden();
  db.posts = db.posts.filter((p) => p !== post);
  db.reactions = db.reactions.filter((r) => r.post_id !== post.id);
  const commentIds = new Set(db.comments.filter((c) => c.post_id === post.id).map((c) => c.id));
  db.comments = db.comments.filter((c) => c.post_id !== post.id);
  db.reports = db.reports.filter((r) => r.post_id !== post.id && !commentIds.has(r.comment_id));
  db.saved_posts = db.saved_posts.filter((s) => s.post_id !== post.id);
  db.comment_likes = db.comment_likes.filter((l) => !commentIds.has(l.comment_id));
  saveDb();
  return { status: 204 };
});

route("GET", "/api/feed/friends", ({ me, query }) => {
  const friendIds = new Set(friendIdsOf(me.id));
  const rows = db.posts.filter((p) => friendIds.has(p.user_id)).sort(byNewest);
  const page = paginate(rows, query);
  return { status: 200, data: { ...page, items: page.items.map((p) => serializePost(p, me.id)) } };
});

route("GET", "/api/feed/hobby/:slug", ({ me, params, query }) => {
  const hobby = db.hobbies.find((h) => h.slug === params.slug);
  if (!hobby) throw notFound("Bu hobi bulunamadı.");
  const rows = db.posts.filter((p) => p.hobby_id === hobby.id).sort(byNewest);
  const page = paginate(rows, query);
  return { status: 200, data: { ...page, items: page.items.map((p) => serializePost(p, me.id)) } };
});

route("PUT", "/api/posts/:id/reaction", ({ me, params, body }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (!REACTION_TYPES.includes(body.type)) throw validation({ type: "Geçersiz bir tepki seçildi." });
  const existing = db.reactions.find((r) => r.post_id === post.id && r.user_id === me.id);
  if (existing) existing.type = body.type;
  else db.reactions.push({ id: nextId(db.reactions), post_id: post.id, user_id: me.id, type: body.type, created_at: nowIso() });
  saveDb();
  return { status: 200, data: { my_reaction: body.type } };
});

// Kimin hangi tepkiyi verdiği: yalnızca gönderinin sahibi görebilir
route("GET", "/api/posts/:id/reactions", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (post.user_id !== me.id) throw forbidden();
  const reactions = db.reactions
    .filter((r) => r.post_id === post.id)
    .sort(byNewest)
    .map((r) => ({ user: serializeUserSummary(findUser(r.user_id)), type: r.type, created_at: r.created_at }));
  return { status: 200, data: reactions };
});

route("DELETE", "/api/posts/:id/reaction", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  db.reactions = db.reactions.filter((r) => !(r.post_id === post.id && r.user_id === me.id));
  saveDb();
  return { status: 204 };
});

route("PUT", "/api/posts/:id/save", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (!db.saved_posts.some((s) => s.post_id === post.id && s.user_id === me.id)) {
    db.saved_posts.push({ user_id: me.id, post_id: post.id, created_at: nowIso() });
    saveDb();
  }
  return { status: 200, data: { is_saved: true } };
});

route("DELETE", "/api/posts/:id/save", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  db.saved_posts = db.saved_posts.filter((s) => !(s.post_id === post.id && s.user_id === me.id));
  saveDb();
  return { status: 204 };
});

// Kaydedilenler: son kaydedilen en üstte
route("GET", "/api/saved", ({ me, query }) => {
  const rows = db.saved_posts
    .filter((s) => s.user_id === me.id)
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : b.post_id - a.post_id))
    .map((s) => findPost(s.post_id))
    .filter(Boolean);
  const page = paginate(rows, query);
  return { status: 200, data: { ...page, items: page.items.map((p) => serializePost(p, me.id)) } };
});

// "Denemek istiyorum" dediklerim: son eklenen en üstte
route("GET", "/api/to-try", ({ me, query }) => {
  const rows = db.reactions
    .filter((r) => r.user_id === me.id && r.type === "denemek_istiyorum")
    .sort(byNewest)
    .map((r) => findPost(r.post_id))
    .filter(Boolean);
  const page = paginate(rows, query);
  return { status: 200, data: { ...page, items: page.items.map((p) => serializePost(p, me.id)) } };
});

route("GET", "/api/posts/:id/comments", ({ me, params }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (!canComment(post, me.id)) return { status: 200, data: [] };
  const comments = db.comments
    .filter((c) => c.post_id === post.id)
    .sort((a, b) => -byNewest(a, b))
    .map((c) => serializeComment(c, me.id));
  return { status: 200, data: comments };
});

route("POST", "/api/posts/:id/comments", ({ me, params, body }) => {
  const post = findPost(Number(params.id));
  if (!post) throw notFound("Bu gönderi bulunamadı.");
  if (!canComment(post, me.id)) throw new MockError(403, "NOT_FRIEND", "Yorumlar yalnızca arkadaşlara açık.");
  const content = String(body.content ?? "").trim();
  if (content.length < 1) throw validation({ content: "Yorum yazmak için bir şeyler yazmalısın." });
  if (content.length > CONFIG.MAX_COMMENT_LENGTH) throw validation({ content: "Yorum en fazla 300 karakter olabilir." });
  assertClean(content);
  // Yanıt: tek seviye; yanıta yanıt da en üstteki yoruma bağlanır, bildirim yanıtlanan kişiye gider
  let parentId = null;
  let replyTo = null;
  if (body.parent_id !== undefined && body.parent_id !== null) {
    const parent = db.comments.find((c) => c.id === Number(body.parent_id));
    if (!parent || parent.post_id !== post.id) throw validation({ parent_id: "Yanıtlamak istediğin yorum bulunamadı; silinmiş olabilir." });
    parentId = parent.parent_id ?? parent.id;
    replyTo = parent.user_id;
  }
  const comment = {
    id: nextId(db.comments), post_id: post.id, user_id: me.id, content, created_at: nowIso(),
    parent_id: parentId, reply_to_user_id: replyTo,
  };
  db.comments.push(comment);
  saveDb();
  return { status: 201, data: serializeComment(comment, me.id) };
});

route("PATCH", "/api/comments/:id", ({ me, params, body }) => {
  const comment = db.comments.find((c) => c.id === Number(params.id));
  if (!comment) throw notFound("Bu yorum bulunamadı.");
  if (comment.user_id !== me.id) throw forbidden();
  if (!canComment(findPost(comment.post_id), me.id)) throw new MockError(403, "NOT_FRIEND", "Yorumlar yalnızca arkadaşlara açık.");
  const content = String(body.content ?? "").trim();
  if (content.length < 1) throw validation({ content: "Yorum yazmak için bir şeyler yazmalısın." });
  if (content.length > CONFIG.MAX_COMMENT_LENGTH) throw validation({ content: "Yorum en fazla 300 karakter olabilir." });
  assertClean(content);
  if (content !== comment.content) {
    comment.content = content;
    comment.updated_at = nowIso();
    saveDb();
  }
  return { status: 200, data: serializeComment(comment, me.id) };
});

route("DELETE", "/api/comments/:id", ({ me, params }) => {
  const comment = db.comments.find((c) => c.id === Number(params.id));
  if (!comment) throw notFound("Bu yorum bulunamadı.");
  if (comment.user_id !== me.id && findPost(comment.post_id).user_id !== me.id) throw forbidden();
  // En üstteki yorum silinince yanıtları ve beğenileri de silinir
  const removed = new Set(db.comments.filter((c) => c === comment || c.parent_id === comment.id).map((c) => c.id));
  db.comments = db.comments.filter((c) => !removed.has(c.id));
  db.comment_likes = db.comment_likes.filter((l) => !removed.has(l.comment_id));
  saveDb();
  return { status: 204 };
});

function visibleComment(me, id) {
  const comment = db.comments.find((c) => c.id === Number(id));
  if (!comment) throw notFound("Bu yorum bulunamadı.");
  if (!canComment(findPost(comment.post_id), me.id)) throw new MockError(403, "NOT_FRIEND", "Yorumlar yalnızca arkadaşlara açık.");
  return comment;
}

route("PUT", "/api/comments/:id/like", ({ me, params }) => {
  const comment = visibleComment(me, params.id);
  if (!db.comment_likes.some((l) => l.comment_id === comment.id && l.user_id === me.id)) {
    db.comment_likes.push({ user_id: me.id, comment_id: comment.id, created_at: nowIso() });
    saveDb();
  }
  return { status: 200, data: serializeComment(comment, me.id) };
});

route("DELETE", "/api/comments/:id/like", ({ me, params }) => {
  const comment = visibleComment(me, params.id);
  db.comment_likes = db.comment_likes.filter((l) => !(l.comment_id === comment.id && l.user_id === me.id));
  saveDb();
  return { status: 200, data: serializeComment(comment, me.id) };
});

route("POST", "/api/reports", ({ me, body }) => {
  const postId = body.post_id != null ? Number(body.post_id) : null;
  const commentId = body.comment_id != null ? Number(body.comment_id) : null;
  if ((postId === null) === (commentId === null)) throw validation({ post_id: "Bir gönderi ya da bir yorum seçmelisin." });
  if (postId !== null && !findPost(postId)) throw notFound("Bu gönderi bulunamadı.");
  if (commentId !== null && !db.comments.some((c) => c.id === commentId)) throw notFound("Bu yorum bulunamadı.");
  const report = { id: nextId(db.reports), reporter_id: me.id, post_id: postId, comment_id: commentId, reason: String(body.reason ?? ""), created_at: nowIso() };
  db.reports.push(report);
  saveDb();
  return { status: 201, data: { id: report.id } };
});

/* Giriş noktası ------------------------------------------------------------- */

/**
 * Bir isteği sahte sunucuda çalıştırır.
 * Gerçek sunucu gibi { status, body } döner; body başarıda { data }, hatada { error } içerir.
 */
export async function handleMockRequest(method, path, body) {
  await ensurePasswordsHashed();
  await new Promise((resolve) => setTimeout(resolve, NETWORK_DELAY_MS));
  const url = new URL(path, "http://mock.local");
  const match = routes
    .map((r) => ({ r, m: r.method === method ? url.pathname.match(r.regex) : null }))
    .find(({ m }) => m);

  try {
    if (!match) throw notFound("Bu adres bulunamadı.");
    let me = null;
    if (match.r.auth) {
      const userId = getSessionUserId();
      me = userId !== null ? findUser(userId) : null;
      if (!me) throw new MockError(401, "UNAUTHORIZED", "Devam etmek için giriş yapmalısın.");
    }
    const result = await match.r.handler({ me, params: match.m.groups ?? {}, query: url.searchParams, body: body ?? {} });
    return { status: result.status, body: result.status === 204 ? null : { data: result.data } };
  } catch (err) {
    if (err instanceof MockError) {
      const error = { code: err.code, message: err.message };
      if (err.fields) error.fields = err.fields;
      return { status: err.status, body: { error } };
    }
    console.error(err);
    return { status: 500, body: { error: { code: "SERVER_ERROR", message: "Bir şeyler ters gitti. Biraz sonra tekrar deneyebilirsin." } } };
  }
}

// Demo sırasında konsoldan kullanmak için
window.resetMockData = () => {
  resetMockData();
  location.reload();
};
