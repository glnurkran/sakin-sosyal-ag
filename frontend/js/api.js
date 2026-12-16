/*
  Sakin Sosyal Ağ — veri katmanı
  Ön yüzün sunucuyla konuştuğu TEK yer burasıdır. Her fonksiyon
  docs/api-sozlesmesi.md'deki bir adrese karşılık gelir.

  USE_MOCK = true  → istekler tarayıcı içindeki sahte sunucuya gider (mock-server.js)
  USE_MOCK = false → istekler gerçek arka yüze gider (aynı adres, aynı biçim)
  Arka yüz hazır olduğunda yalnızca bu sabit değişir; sayfa kodu değişmez.

  Geliştirme anahtarı: arka yüz parça parça yazılırken gerçek sunucuyu denemek için
  tarayıcı konsolunda  localStorage.setItem("sakin-api", "gercek")  yazıp sayfayı yenile;
  sahte sunucuya dönmek için  localStorage.removeItem("sakin-api").
*/

const API_OVERRIDE = globalThis.localStorage?.getItem("sakin-api");

export const USE_MOCK = API_OVERRIDE ? API_OVERRIDE !== "gercek" : true;

/** Sunucunun döndürdüğü hata. code: api-sozlesmesi.md "Hata kodları" */
export class ApiError extends Error {
  constructor(status, { code, message, fields } = {}) {
    super(message || "Bir şeyler ters gitti. Biraz sonra tekrar deneyebilirsin.");
    this.status = status;
    this.code = code || "SERVER_ERROR";
    this.fields = fields || null;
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
  }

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
export const getMe = () => get("/api/auth/me");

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

export const getComments = (postId) => get(`/api/posts/${postId}/comments`);
export const createComment = (postId, content) => post(`/api/posts/${postId}/comments`, { content });
export const deleteComment = (commentId) => del(`/api/comments/${commentId}`);

export const createReport = (data) => post("/api/reports", data);
