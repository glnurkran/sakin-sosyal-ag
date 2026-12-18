import { Router } from "express";
import { db, stmt } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, notFoundError, validationError } from "../middleware/errors.js";
import { findUserById, findUserByUsername, toProfile, toUserCard } from "../services/users.service.js";
import { toMe } from "../utils/serialize.js";
import { isStoredUrl, persistImage, removeStored } from "../services/images.service.js";
import { checkName, checkUsername, checkHobbyIds, checkImage, normalizeUsername } from "../utils/validate.js";
import { COVERS, MAX_BIO_LENGTH, MAX_PHOTO_CHARS, SEARCH_LIMIT, SUGGESTION_LIMIT } from "../config.js";

const router = Router();
router.use(requireAuth);

const searchStmt = stmt(`
  SELECT * FROM users
  WHERE id <> @me AND (instr(tr_lower(name), @q) > 0 OR instr(username, @q) > 0)
  ORDER BY created_at DESC, id DESC
  LIMIT @limit
`);

// En az 1 ortak hobisi olan, arkadaş olmayan ve arasında herhangi bir istek kaydı bulunmayan kişiler;
// ortak hobi sayısı çoktan aza, sonra yeniden eskiye kayıt (rehber 7. bölüm).
const suggestionsStmt = stmt(`
  SELECT u.*, COUNT(*) AS common_count
  FROM users u
  JOIN user_hobbies theirs ON theirs.user_id = u.id
  JOIN user_hobbies mine ON mine.hobby_id = theirs.hobby_id AND mine.user_id = @me
  WHERE u.id <> @me
    AND NOT EXISTS (
      SELECT 1 FROM friendships f
      WHERE (f.sender_id = @me AND f.receiver_id = u.id) OR (f.sender_id = u.id AND f.receiver_id = @me)
    )
  GROUP BY u.id
  ORDER BY common_count DESC, u.created_at DESC, u.id DESC
  LIMIT @limit
`);

const usernameOwner = stmt("SELECT id FROM users WHERE username = ?");
const deleteHobbies = stmt("DELETE FROM user_hobbies WHERE user_id = ?");
const insertHobby = stmt("INSERT INTO user_hobbies (user_id, hobby_id) VALUES (?, ?)");


// GET /api/users/search?q= — en az 2 karakter, ad veya kullanıcı adında geçen, en fazla 20
router.get("/search", (req, res) => {
  const q = String(req.query.q ?? "").trim().toLocaleLowerCase("tr-TR");
  if (q.length < 2) throw validationError({ q: "Aramak için en az 2 harf yazmalısın." });
  const users = searchStmt.all({ me: req.user.id, q, limit: SEARCH_LIMIT });
  res.json({ data: users.map((u) => toUserCard(u, req.user.id)) });
});

// GET /api/users/suggestions — "Seninle aynı hobileri seçenler", en fazla 5
router.get("/suggestions", (req, res) => {
  const users = suggestionsStmt.all({ me: req.user.id, limit: SUGGESTION_LIMIT });
  res.json({ data: users.map((u) => toUserCard(u, req.user.id)) });
});

// PATCH /api/users/me — yalnızca gönderilen alanlar değişir
router.patch("/me", (req, res) => {
  const body = req.body ?? {};
  const me = findUserById(req.user.id);
  const fields = {};
  const changes = {};

  // Değişmeyen ad ve kullanıcı adı yeniden denetlenmez (eski kurallarla alınmış olabilir)
  if (body.name !== undefined) {
    const name = String(body.name ?? "").trim();
    const error = name === me.name ? null : checkName(name);
    if (error) fields.name = error;
    else changes.name = name;
  }
  if (body.username !== undefined) {
    const username = normalizeUsername(body.username);
    const error = username === me.username ? null : checkUsername(username);
    if (error) fields.username = error;
    else changes.username = username;
  }
  if (body.bio !== undefined) {
    const bio = String(body.bio ?? "").trim();
    if (bio.length > MAX_BIO_LENGTH) fields.bio = `Hakkında yazısı en fazla ${MAX_BIO_LENGTH} karakter olabilir.`;
    else changes.bio = bio;
  }
  if (body.cover !== undefined) {
    if (COVERS.includes(body.cover)) changes.cover = body.cover;
    else fields.cover = "Bu kapak kullanılamıyor. Listeden birini seçebilirsin.";
  }
  // Fotoğraf: yalnızca değiştiyse işlenir. Kayıtlı bir yol ancak kişinin kendi fotoğrafıysa kabul edilir.
  let photo;
  if (body.photo_url !== undefined) {
    const { value, error } = checkImage(body.photo_url, MAX_PHOTO_CHARS);
    if (error) fields.photo_url = error;
    else if (value !== (me.photo_url ?? null)) {
      if (isStoredUrl(value)) fields.photo_url = "Bu fotoğraf kaydedilemedi. Başka bir görsel seçebilirsin.";
      else photo = value;
    }
  }
  let hobbyIds;
  if (body.hobby_ids !== undefined) {
    const error = checkHobbyIds(body.hobby_ids);
    if (error) fields.hobby_ids = error;
    else hobbyIds = body.hobby_ids.map(Number);
  }
  if (Object.keys(fields).length) throw validationError(fields);

  if (changes.username && changes.username !== me.username) {
    const owner = usernameOwner.get(changes.username);
    if (owner && owner.id !== me.id) {
      throw new AppError(409, "USERNAME_TAKEN", "Bu kullanıcı adı alınmış, başka bir tane deneyebilirsin.");
    }
  }

  // Bütün kontroller geçtikten sonra yeni fotoğraf dosyaya yazılır
  if (photo !== undefined) {
    const { value, error } = persistImage(photo);
    if (error) throw validationError({ photo_url: error });
    changes.photo_url = value;
  }

  db.transaction(() => {
    const columns = Object.keys(changes);
    if (columns.length) {
      // Sütun adları yukarıdaki sabit listeden gelir; kullanıcı girdisi yalnızca parametre olarak geçer.
      db.prepare(`UPDATE users SET ${columns.map((c) => `${c} = @${c}`).join(", ")} WHERE id = @id`)
        .run({ ...changes, id: me.id });
    }
    if (hobbyIds) {
      deleteHobbies.run(me.id);
      for (const hobbyId of hobbyIds) insertHobby.run(me.id, hobbyId);
    }
  })();

  // Eski fotoğraf dosyası artık kullanılmıyor
  if (changes.photo_url !== undefined) removeStored(me.photo_url);

  res.json({ data: toMe(findUserById(me.id)) });
});

// GET /api/users/:username — Profile
router.get("/:username", (req, res) => {
  const user = findUserByUsername(req.params.username);
  if (!user) throw notFoundError("Bu kullanıcı bulunamadı.");
  res.json({ data: toProfile(user, req.user.id) });
});

export default router;
