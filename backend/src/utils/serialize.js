// Ortak nesne biçimleri (docs/api-sozlesmesi.md "Ortak nesneler").
// Hobby ve UserSummary tek yerde yazılır; tüm adresler buradan kullanır.
import { stmt } from "../db/connection.js";

export const toHobby = (h) => ({ id: h.id, name: h.name, slug: h.slug });

export const toUserSummary = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  photo_url: u.photo_url ?? null,
});

const hobbiesOfStmt = stmt(`
  SELECT h.id, h.name, h.slug
  FROM user_hobbies uh JOIN hobbies h ON h.id = uh.hobby_id
  WHERE uh.user_id = ?
  ORDER BY h.id
`);

/** Kullanıcının hobileri, id sırasıyla [Hobby]. */
export const hobbiesOf = (userId) => hobbiesOfStmt.all(userId).map(toHobby);

/** Me: oturum sahibinin kendi bilgisi (e-posta dahil). */
export const toMe = (u) => ({
  id: u.id,
  name: u.name,
  username: u.username,
  email: u.email,
  bio: u.bio ?? "",
  photo_url: u.photo_url ?? null,
  cover: u.cover,
  hobbies: hobbiesOf(u.id),
});
