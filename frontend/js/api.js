/*
  Sakin Sosyal Ağ — veri katmanı
  Ön yüzün sunucuyla konuştuğu TEK yer burasıdır. Her fonksiyon
  docs/api-sozlesmesi.md'deki bir adrese karşılık gelir.

  USE_MOCK = false → istekler gerçek arka yüze gider (varsayılan; sunucu: npm run dev)
  USE_MOCK = true  → istekler tarayıcı içindeki sahte sunucuya gider (mock-server.js)

  Sahte veri modu, arka yüz çalışmadan ön yüzü göstermek içindir (ör. yalnızca statik
  bir sunucuyla). Açmak için herhangi bir sayfayı  ?veri=sahte  ile aç; tarayıcı bunu
  hatırlar. Gerçek sunucuya dönmek için  ?veri=gercek  ile aç. Sayfa kodu değişmez.
*/

const MODE_KEY = "sakin-veri";

function readMode() {
  const storage = globalThis.localStorage;
  if (!storage) return "gercek";
  const fromUrl = new URLSearchParams(globalThis.location?.search ?? "").get("veri");
  if (fromUrl === "sahte") storage.setItem(MODE_KEY, "sahte");
  if (fromUrl === "gercek") storage.removeItem(MODE_KEY);
  storage.removeItem("sakin-api"); // geliştirme sırasında kullanılan eski anahtar
  return storage.getItem(MODE_KEY) === "sahte" ? "sahte" : "gercek";
}

export const USE_MOCK = readMode() === "sahte";

/** Sunucunun döndürdüğü hata. code: api-sozlesmesi.md "Hata kodları" */
export class ApiError extends Error {
  constructor(status, { code, message, fields } = {}) {
    super(message || "Bir şeyler ters gitti. Biraz sonra tekrar deneyebilirsin.");
    this.status = status;
    this.code = code || "SERVER_ERROR";
    this.fields = fields || null;
  }
}

// Üst menünün son hâli (ad, fotoğraf, noktalar): sayfa geçişinde menü sunucuyu beklemeden çizilsin diye
// sekme açık kaldıkça saklanır. Oturum kapanınca (401) silinir.
const HEADER_KEY = "sakin-ust-menu";

export function recallHeader() {
  try {
    return JSON.parse(sessionStorage.getItem(HEADER_KEY));
  } catch {
    return null;
  }
}

export function rememberHeader(value) {
  try {
    sessionStorage.setItem(HEADER_KEY, JSON.stringify(value));
  } catch {
    /* depolama kapalı: menü her sayfada yanıt gelince çizilir */
  }
}

function forgetHeader() {
  try {
    sessionStorage.removeItem(HEADER_KEY);
  } catch {
    /* depolama kapalı */
  }
}

async function send(method, path, body) {
  let status;
  let payload;

  if (USE_MOCK) {
    const { handleMockRequest } = await import("./mock-server.js");
    ({ status, body: payload } = await handleMockRequest(method, path, body));
  } else {
    let response;
    try {
      response = await fetch(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        credentials: "same-origin",
      });
    } catch {
      throw new ApiError(0, { code: "NETWORK", message: "Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar deneyebilirsin." });
    }
    status = response.status;
    payload = status === 204 ? null : await response.json().catch(() => null);
    // Hata yanıtı bizim biçimimizde değilse (ör. yalnızca statik sunucu açık, arka yüz yok) adres sunucuya ulaşmamıştır.
    if (status >= 400 && !payload?.error) {
      throw new ApiError(status, { code: "NETWORK", message: "Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar deneyebilirsin." });
    }
  }

  if (status === 401) forgetHeader();
  if (status >= 400) throw new ApiError(status, payload?.error);
  return payload ? payload.data : null;
}

const get = (path) => send("GET", path);
const post = (path, body) => send("POST", path, body ?? {});
const patch = (path, body) => send("PATCH", path, body);
const put = (path, body) => send("PUT", path, body);
const del = (path) => send("DELETE", path);
const q = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)).toString();
  return s ? `?${s}` : "";
};
const enc = encodeURIComponent;

/* Kişi 1: kullanıcı, arkadaşlık, bildirim noktası */

export const register = (data) => post("/api/auth/register", data);
export const login = (email, password) => post("/api/auth/login", { email, password });
export const logout = () => post("/api/auth/logout");
// Aynı anda menü de sayfa da sorar; tek istek ikisine de yeter
let pendingMe = null;
export const getMe = () => (pendingMe ??= get("/api/auth/me").finally(() => { pendingMe = null; }));
export const getAuthOptions = () => get("/api/auth/options"); // { invite_required, demo }

export const getHobbies = () => get("/api/hobbies");

export const getProfile = (username) => get(`/api/users/${enc(username)}`);
export const updateMe = (data) => patch("/api/users/me", data);
export const searchUsers = (text) => get(`/api/users/search${q({ q: text })}`);
export const getSuggestions = () => get("/api/users/suggestions");

export const getFriends = () => get("/api/friends");
export const getFriendRequests = () => get("/api/friends/requests");
export const sendFriendRequest = (receiverId) => post("/api/friends/requests", { receiver_id: receiverId });
export const acceptFriendRequest = (requestId) => post(`/api/friends/requests/${requestId}/accept`);
export const rejectFriendRequest = (requestId) => post(`/api/friends/requests/${requestId}/reject`);
export const cancelFriendRequest = (requestId) => del(`/api/friends/requests/${requestId}`);
export const removeFriend = (userId) => del(`/api/friends/${userId}`);

export const getNotificationDot = () => get("/api/notifications/dot");
export const getNotifications = () => get("/api/notifications");
export const markNotificationsSeen = () => post("/api/notifications/seen");

/* Kişi 2: gönderi, akış, tepki, yorum, şikayet */

export const getQuota = () => get("/api/posts/quota");
export const createPost = (data) => post("/api/posts", data);
export const getPost = (postId) => get(`/api/posts/${postId}`);
export const updatePost = (postId, data) => patch(`/api/posts/${postId}`, data);
export const deletePost = (postId) => del(`/api/posts/${postId}`);

export const getFriendsFeed = (page = 1) => get(`/api/feed/friends${q({ page })}`);
export const getHobbyFeed = (slug, page = 1) => get(`/api/feed/hobby/${enc(slug)}${q({ page })}`);
export const getUserPosts = (username, page = 1) => get(`/api/users/${enc(username)}/posts${q({ page })}`);

export const setReaction = (postId, type) => put(`/api/posts/${postId}/reaction`, { type });
export const removeReaction = (postId) => del(`/api/posts/${postId}/reaction`);
export const getReactions = (postId) => get(`/api/posts/${postId}/reactions`); // yalnızca gönderi sahibi

export const savePost = (postId) => put(`/api/posts/${postId}/save`);
export const unsavePost = (postId) => del(`/api/posts/${postId}/save`);
export const getSaved = (page = 1) => get(`/api/saved${q({ page })}`); // yalnızca kendi kaydettiklerim
export const getToTry = (page = 1) => get(`/api/to-try${q({ page })}`); // yalnızca kendi "Denemek istiyorum" dediklerim

export const getComments = (postId) => get(`/api/posts/${postId}/comments`);
// parentId verilirse yanıt olur (tek seviye; yanıta yanıt da en üstteki yoruma bağlanır)
export const createComment = (postId, content, parentId = null) =>
  post(`/api/posts/${postId}/comments`, parentId ? { content, parent_id: parentId } : { content });
export const likeComment = (commentId) => put(`/api/comments/${commentId}/like`);
export const unlikeComment = (commentId) => del(`/api/comments/${commentId}/like`);
export const updateComment = (commentId, content) => patch(`/api/comments/${commentId}`, { content });
export const deleteComment = (commentId) => del(`/api/comments/${commentId}`);

export const createReport = (data) => post("/api/reports", data);
