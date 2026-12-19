import { Router } from "express";
import { db, stmt, NOW_SQL } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, asyncHandler, forbiddenError, notFoundError, validationError } from "../middleware/errors.js";
import { fetchSpotifyLink, findSpotifyUrl } from "../services/links.service.js";
import { getPost, quotaFor, REACTION_TYPES } from "../services/posts.service.js";
import { containsBadWord } from "../utils/badwords.js";
import { toUserSummary } from "../utils/serialize.js";
import { MAX_POST_LENGTH, MAX_POST_IMAGE_CHARS } from "../config.js";
import { checkImage } from "../utils/validate.js";
import { isStoredUrl, persistImage, removeStored } from "../services/images.service.js";

const router = Router();
router.use(requireAuth);

const ownsHobby = stmt("SELECT 1 FROM user_hobbies WHERE user_id = ? AND hobby_id = ?");
const postOwner = stmt("SELECT id, user_id, content, hobby_id, image_url, link_url, link_image FROM posts WHERE id = ?");
const insertPost = stmt(`
  INSERT INTO posts (user_id, hobby_id, content, image_url, link_url, link_title, link_image)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
const deletePost = stmt("DELETE FROM posts WHERE id = ?");

const postNotFound = () => notFoundError("Bu gönderi bulunamadı.");
const inappropriate = () => new AppError(422, "INAPPROPRIATE_CONTENT",
  "Bu metinde uygun olmayan bir ifade var gibi görünüyor. Düzenleyip tekrar deneyebilirsin.");

const parseId = (value) => (/^\d+$/.test(String(value)) ? Number(value) : null);

/** Gönderi alanlarını doğrular. partial: düzenlemede yalnızca gönderilen alanlar kontrol edilir. */
function checkPostFields(userId, body, { partial, currentImage = null, currentHobby = null }) {
  const fields = {};
  let content;
  let hobbyId;
  let imageUrl;
  // Fotoğraf yalnızca değiştiyse işlenir; kayıtlı bir yol ancak bu gönderinin kendi fotoğrafıysa kabul edilir
  if (body.image_url !== undefined) {
    const { value, error } = checkImage(body.image_url, MAX_POST_IMAGE_CHARS);
    if (error) fields.image_url = error;
    else if (value !== currentImage) {
      if (isStoredUrl(value)) fields.image_url = "Bu fotoğraf kaydedilemedi. Başka bir görsel seçebilirsin.";
      else imageUrl = value;
    }
  }
  if (!partial || body.content !== undefined) {
    content = String(body.content ?? "").trim();
    if (content.length < 1) fields.content = "Paylaşmak için bir şeyler yazmalısın.";
    else if (content.length > MAX_POST_LENGTH) fields.content = `Gönderi en fazla ${MAX_POST_LENGTH} karakter olabilir.`;
  }
  if (!partial || body.hobby_id !== undefined) {
    hobbyId = parseId(body.hobby_id);
    // Hobiyi sonradan bırakan kişi, gönderisini aynı hobide tutarak düzeltebilir
    if (!hobbyId || (hobbyId !== currentHobby && !ownsHobby.get(userId, hobbyId))) fields.hobby_id = "Gönderi için kendi hobilerinden birini seçmelisin.";
  }
  if (partial && content === undefined && hobbyId === undefined && body.image_url === undefined) {
    fields.content = "Değiştirmek için gönderinin metnini, hobisini ya da fotoğrafını göndermelisin.";
  }
  if (Object.keys(fields).length) throw validationError(fields);
  if (content !== undefined && containsBadWord(content)) throw inappropriate();
  return { content, hobbyId, imageUrl };
}

/** Gönderiyi bulur; sahibi değilse 403. */
function findOwnPost(req) {
  const id = parseId(req.params.id);
  const post = id && postOwner.get(id);
  if (!post) throw postNotFound();
  if (post.user_id !== req.user.id) throw forbiddenError();
  return post;
}

// GET /api/posts/quota — { limit, used, left }
router.get("/quota", (req, res) => {
  res.json({ data: quotaFor(req.user.id) });
});

function checkQuota(userId) {
  if (quotaFor(userId).left === 0) throw new AppError(429, "DAILY_LIMIT", "Bugünkü hakların doldu, yarın görüşürüz.");
}

/** Kapak resmini dosyaya yazar; resim yoksa ya da okunamıyorsa null (kart resimsiz çıkar). */
const storeCover = (link) => (link?.cover ? persistImage(link.cover).value ?? null : null);

// POST /api/posts — { hobby_id, content, image_url? } → 201 Post
router.post("/", asyncHandler(async (req, res) => {
  const { content, hobbyId, imageUrl } = checkPostFields(req.user.id, req.body ?? {}, { partial: false });
  checkQuota(req.user.id);
  const spotifyUrl = findSpotifyUrl(content);
  const link = spotifyUrl && await fetchSpotifyLink(spotifyUrl);
  checkQuota(req.user.id); // Spotify beklenirken aynı kişi başka bir gönderi paylaşmış olabilir
  const image = persistImage(imageUrl ?? null);
  if (image.error) throw validationError({ image_url: image.error });
  const { lastInsertRowid } = insertPost.run(
    req.user.id, hobbyId, content, image.value, link?.url ?? null, link?.title ?? null, storeCover(link),
  );
  res.status(201).json({ data: getPost(Number(lastInsertRowid), req.user.id) });
}));

// GET /api/posts/:id — Post
router.get("/:id", (req, res) => {
  const id = parseId(req.params.id);
  const post = id && getPost(id, req.user.id);
  if (!post) throw postNotFound();
  res.json({ data: post });
});

// PATCH /api/posts/:id — { content?, hobby_id?, image_url? }; yalnızca sahibi; created_at değişmez.
// Bir şey gerçekten değiştiyse is_edited true olur; aynı içerikle kaydetmek gönderiyi "düzenlendi" yapmaz.
// image_url: null fotoğrafı kaldırır.
router.patch("/:id", asyncHandler(async (req, res) => {
  let post = findOwnPost(req);
  const { content, hobbyId, imageUrl } = checkPostFields(req.user.id, req.body ?? {}, { partial: true, currentImage: post.image_url ?? null, currentHobby: post.hobby_id });
  const changed = (content !== undefined && content !== post.content)
    || (hobbyId !== undefined && hobbyId !== post.hobby_id)
    || imageUrl !== undefined; // checkPostFields aynı fotoğrafı zaten eler
  if (!changed) {
    res.json({ data: getPost(post.id, req.user.id) });
    return;
  }
  // Spotify bağlantısı değiştiyse (eklendi, kalktı, başka şarkı) kart da yenilenir
  const spotifyUrl = content === undefined ? post.link_url : findSpotifyUrl(content);
  const linkChanged = spotifyUrl !== post.link_url;
  const link = linkChanged && spotifyUrl ? await fetchSpotifyLink(spotifyUrl) : null;
  if (link) post = findOwnPost(req); // beklerken silinmiş olabilir

  const sets = ["is_edited = 1", `updated_at = ${NOW_SQL}`];
  const params = { id: post.id };
  if (content !== undefined) { sets.push("content = @content"); params.content = content; }
  if (hobbyId !== undefined) { sets.push("hobby_id = @hobby_id"); params.hobby_id = hobbyId; }
  if (imageUrl !== undefined) {
    const image = persistImage(imageUrl);
    if (image.error) throw validationError({ image_url: image.error });
    sets.push("image_url = @image_url");
    params.image_url = image.value;
  }
  if (linkChanged) {
    sets.push("link_url = @link_url", "link_title = @link_title", "link_image = @link_image");
    Object.assign(params, { link_url: link?.url ?? null, link_title: link?.title ?? null, link_image: storeCover(link) });
  }
  // Sütun adları yukarıdaki sabit listeden gelir; kullanıcı girdisi yalnızca parametre olarak geçer.
  db.prepare(`UPDATE posts SET ${sets.join(", ")} WHERE id = @id`).run(params);
  if (imageUrl !== undefined) removeStored(post.image_url); // eski fotoğraf dosyası artık kullanılmıyor
  if (linkChanged) removeStored(post.link_image);
  res.json({ data: getPost(post.id, req.user.id) });
}));

/* Tepkiler ---------------------------------------------------------------- */

const postExists = stmt("SELECT id, user_id FROM posts WHERE id = ?");
const upsertReaction = stmt(`
  INSERT INTO reactions (post_id, user_id, type) VALUES (?, ?, ?)
  ON CONFLICT (post_id, user_id) DO UPDATE SET type = excluded.type
`);
const deleteReaction = stmt("DELETE FROM reactions WHERE post_id = ? AND user_id = ?");
const reactionsOfPost = stmt(`
  SELECT r.type, r.created_at, u.id, u.name, u.username, u.photo_url
  FROM reactions r JOIN users u ON u.id = r.user_id
  WHERE r.post_id = ?
  ORDER BY r.created_at DESC, r.id DESC
`);

function findPostOr404(req) {
  const id = parseId(req.params.id);
  const post = id && postExists.get(id);
  if (!post) throw postNotFound();
  return post;
}

// PUT /api/posts/:id/reaction — { type }; tek tepki, başka tür seçmek değiştirir. Arkadaşlık gerekmez.
router.put("/:id/reaction", (req, res) => {
  const post = findPostOr404(req);
  const type = req.body?.type;
  if (!REACTION_TYPES.includes(type)) throw validationError({ type: "Geçersiz bir tepki seçildi." });
  upsertReaction.run(post.id, req.user.id, type);
  res.json({ data: { my_reaction: type } });
});

// DELETE /api/posts/:id/reaction — kendi tepkimi geri alırım (yoksa da 204)
router.delete("/:id/reaction", (req, res) => {
  const post = findPostOr404(req);
  deleteReaction.run(post.id, req.user.id);
  res.status(204).end();
});

// GET /api/posts/:id/reactions — kimin hangi tepkiyi verdiği; yalnızca gönderinin sahibi görür
router.get("/:id/reactions", (req, res) => {
  const post = findPostOr404(req);
  if (post.user_id !== req.user.id) throw forbiddenError("Tepkileri yalnızca gönderinin sahibi görebilir.");
  const rows = reactionsOfPost.all(post.id);
  res.json({
    data: rows.map((r) => ({
      user: toUserSummary(r),
      type: r.type,
      created_at: r.created_at,
    })),
  });
});

/* Kaydetme ("sonra okuyacağım") ---------------------------------------------- */

const savePost = stmt("INSERT OR IGNORE INTO saved_posts (user_id, post_id) VALUES (?, ?)");
const unsavePost = stmt("DELETE FROM saved_posts WHERE user_id = ? AND post_id = ?");

// PUT /api/posts/:id/save — gönderiyi kaydeder (zaten kayıtlıysa bir şey değişmez) → { is_saved: true }
router.put("/:id/save", (req, res) => {
  const post = findPostOr404(req);
  savePost.run(req.user.id, post.id);
  res.json({ data: { is_saved: true } });
});

// DELETE /api/posts/:id/save — kaydedilenlerden çıkarır (kayıtlı değilse de 204)
router.delete("/:id/save", (req, res) => {
  const post = findPostOr404(req);
  unsavePost.run(req.user.id, post.id);
  res.status(204).end();
});

// DELETE /api/posts/:id — yalnızca sahibi; tepkiler, yorumlar ve şikayetler de silinir (ON DELETE CASCADE)
router.delete("/:id", (req, res) => {
  const post = findOwnPost(req);
  deletePost.run(post.id);
  removeStored(post.image_url);
  removeStored(post.link_image);
  res.status(204).end();
});

export default router;
