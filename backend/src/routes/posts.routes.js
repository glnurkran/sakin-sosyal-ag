import { Router } from "express";
import { db, stmt, NOW_SQL } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, forbiddenError, notFoundError, validationError } from "../middleware/errors.js";
import { getPost, quotaFor } from "../services/posts.service.js";
import { containsBadWord } from "../utils/badwords.js";
import { MAX_POST_LENGTH } from "../config.js";

// Tepki adresleri (/:id/reaction, /:id/reactions) sonraki adımda bu dosyaya eklenecek.
const router = Router();
router.use(requireAuth);

const ownsHobby = stmt("SELECT 1 FROM user_hobbies WHERE user_id = ? AND hobby_id = ?");
const postOwner = stmt("SELECT id, user_id FROM posts WHERE id = ?");
const insertPost = stmt("INSERT INTO posts (user_id, hobby_id, content) VALUES (?, ?, ?)");
const deletePost = stmt("DELETE FROM posts WHERE id = ?");

const postNotFound = () => notFoundError("Bu gönderi bulunamadı.");
const inappropriate = () => new AppError(422, "INAPPROPRIATE_CONTENT",
  "Bu metinde uygun olmayan bir ifade var gibi görünüyor. Düzenleyip tekrar deneyebilirsin.");

const parseId = (value) => (/^\d+$/.test(String(value)) ? Number(value) : null);

/** Gönderi alanlarını doğrular. partial: düzenlemede yalnızca gönderilen alanlar kontrol edilir. */
function checkPostFields(userId, body, { partial }) {
  const fields = {};
  let content;
  let hobbyId;
  if (!partial || body.content !== undefined) {
    content = String(body.content ?? "").trim();
    if (content.length < 1) fields.content = "Paylaşmak için bir şeyler yazmalısın.";
    else if (content.length > MAX_POST_LENGTH) fields.content = `Gönderi en fazla ${MAX_POST_LENGTH} karakter olabilir.`;
  }
  if (!partial || body.hobby_id !== undefined) {
    hobbyId = parseId(body.hobby_id);
    if (!hobbyId || !ownsHobby.get(userId, hobbyId)) fields.hobby_id = "Gönderi için kendi hobilerinden birini seçmelisin.";
  }
  if (partial && content === undefined && hobbyId === undefined) {
    fields.content = "Değiştirmek için gönderinin metnini ya da hobisini göndermelisin.";
  }
  if (Object.keys(fields).length) throw validationError(fields);
  if (content !== undefined && containsBadWord(content)) throw inappropriate();
  return { content, hobbyId };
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

// POST /api/posts — { hobby_id, content } → 201 Post
router.post("/", (req, res) => {
  const { content, hobbyId } = checkPostFields(req.user.id, req.body ?? {}, { partial: false });
  if (quotaFor(req.user.id).left === 0) {
    throw new AppError(429, "DAILY_LIMIT", "Bugünkü hakların doldu, yarın görüşürüz.");
  }
  const { lastInsertRowid } = insertPost.run(req.user.id, hobbyId, content);
  res.status(201).json({ data: getPost(Number(lastInsertRowid), req.user.id) });
});

// GET /api/posts/:id — Post
router.get("/:id", (req, res) => {
  const id = parseId(req.params.id);
  const post = id && getPost(id, req.user.id);
  if (!post) throw postNotFound();
  res.json({ data: post });
});

// PATCH /api/posts/:id — { content?, hobby_id? }; yalnızca sahibi; is_edited true olur, created_at değişmez
router.patch("/:id", (req, res) => {
  const post = findOwnPost(req);
  const { content, hobbyId } = checkPostFields(req.user.id, req.body ?? {}, { partial: true });
  const sets = ["is_edited = 1", `updated_at = ${NOW_SQL}`];
  const params = { id: post.id };
  if (content !== undefined) { sets.push("content = @content"); params.content = content; }
  if (hobbyId !== undefined) { sets.push("hobby_id = @hobby_id"); params.hobby_id = hobbyId; }
  // Sütun adları yukarıdaki sabit listeden gelir; kullanıcı girdisi yalnızca parametre olarak geçer.
  db.prepare(`UPDATE posts SET ${sets.join(", ")} WHERE id = @id`).run(params);
  res.json({ data: getPost(post.id, req.user.id) });
});

// DELETE /api/posts/:id — yalnızca sahibi; tepkiler, yorumlar ve şikayetler de silinir (ON DELETE CASCADE)
router.delete("/:id", (req, res) => {
  const post = findOwnPost(req);
  deletePost.run(post.id);
  res.status(204).end();
});

export default router;
