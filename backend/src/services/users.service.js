// Kullanıcı ve arkadaşlık ilişkisi yardımcıları: profil, kart, arkadaşlık durumu.
// Gönderi tarafı da (yorum izni, akış) arkadaşlık bilgisini buradan alır.
import { stmt } from "../db/connection.js";
import { hobbiesOf, toUserSummary } from "../utils/serialize.js";

const userById = stmt("SELECT * FROM users WHERE id = ?");
const userByUsername = stmt("SELECT * FROM users WHERE username = ?");
const friendshipStmt = stmt(`
  SELECT * FROM friendships
  WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
`);
const friendIdsStmt = stmt(`
  SELECT CASE WHEN sender_id = @id THEN receiver_id ELSE sender_id END AS friend_id
  FROM friendships
  WHERE status = 'kabul' AND (sender_id = @id OR receiver_id = @id)
`);
const friendCountStmt = stmt(`
  SELECT COUNT(*) AS c FROM friendships
  WHERE status = 'kabul' AND (sender_id = @id OR receiver_id = @id)
`);
const commonHobbiesStmt = stmt(`
  SELECT h.id, h.name, h.slug
  FROM user_hobbies mine
  JOIN user_hobbies theirs ON theirs.hobby_id = mine.hobby_id AND theirs.user_id = ?
  JOIN hobbies h ON h.id = mine.hobby_id
  WHERE mine.user_id = ?
  ORDER BY h.id
`);

export const findUserById = (id) => userById.get(id);
export const findUserByUsername = (username) => userByUsername.get(String(username ?? "").toLowerCase());

/** İki kişi arasındaki tek arkadaşlık kaydı (iki yönden biri) ya da undefined. */
export const friendshipBetween = (a, b) => friendshipStmt.get(a, b, b, a);

export function areFriends(a, b) {
  return friendshipBetween(a, b)?.status === "kabul";
}

export const friendIdsOf = (userId) => friendIdsStmt.all({ id: userId }).map((r) => r.friend_id);

/** Diğer kişinin hobilerinden benimle ortak olanlar, [Hobby]. */
export const commonHobbies = (meId, otherId) => commonHobbiesStmt.all(otherId, meId);

/**
 * Profile/UserCard içindeki friendship alanı (api-sozlesmesi.md).
 * Reddedilen istek: gönderen için "istek_gonderildi" görünür ama geri çekilemez (request_id null);
 * reddeden için "yok" görünür, isterse kendisi istek gönderebilir.
 */
export function friendshipFor(meId, otherId) {
  if (meId === otherId) return { status: "kendisi", request_id: null };
  const f = friendshipBetween(meId, otherId);
  if (!f) return { status: "yok", request_id: null };
  if (f.status === "kabul") return { status: "arkadas", request_id: null };
  if (f.status === "bekliyor") {
    return f.sender_id === meId
      ? { status: "istek_gonderildi", request_id: f.id }
      : { status: "istek_geldi", request_id: f.id };
  }
  return f.sender_id === meId
    ? { status: "istek_gonderildi", request_id: null }
    : { status: "yok", request_id: null };
}

export function toProfile(user, meId) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    bio: user.bio ?? "",
    photo_url: user.photo_url ?? null,
    cover: user.cover,
    hobbies: hobbiesOf(user.id),
    common_hobbies: user.id === meId ? [] : commonHobbies(meId, user.id),
    friend_count: friendCountStmt.get({ id: user.id }).c,
    friendship: friendshipFor(meId, user.id),
  };
}

export function toUserCard(user, meId) {
  return {
    user: toUserSummary(user),
    common_hobbies: commonHobbies(meId, user.id),
    friendship: friendshipFor(meId, user.id),
  };
}
