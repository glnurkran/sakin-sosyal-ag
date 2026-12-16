import { Router } from "express";
import { stmt, NOW_SQL } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, forbiddenError, notFoundError, validationError } from "../middleware/errors.js";
import { areFriends } from "../services/users.service.js";
import { containsBadWord } from "../utils/badwords.js";
import { toUserSummary } from "../utils/serialize.js";
import { MAX_COMMENT_LENGTH } from "../config.js";

// /api altına bağlanır; bu yüzden requireAuth her adrese ayrı konur (feed.routes.js'teki nedenle).
const router = Router();

const postById = stmt("SELECT id, user_id FROM posts WHERE id = ?");
const commentById = stmt("SELECT id, user_id, post_id FROM comments WHERE id = ?");
const COMMENT_SELECT = `
  SELECT c.id, c.content, c.created_at, c.updated_at, c.user_id, u.name, u.username, u.photo_url
  FROM comments c JOIN users u ON u.id = c.user_id
`;
const commentsOfPost = stmt(`${COMMENT_SELECT} WHERE c.post_id = ? ORDER BY c.created_at ASC, c.id ASC`);
const commentWithAuthor = stmt(`${COMMENT_SELECT} WHERE c.id = ?`);
const insertComment = stmt("INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)");
const deleteComment = stmt("DELETE FROM comments WHERE id = ?");
const updateComment = stmt(`UPDATE comments SET content = ?, updated_at = ${NOW_SQL} WHERE id = ?`);

const parseId = (value) => (/^\d+$/.test(String(value)) ? Number(value) : null);

/** Comment nesnesi (api-sozlesmesi.md). */
const toComment = (row, meId) => ({
  id: row.id,
  author: toUserSummary({ id: row.user_id, name: row.name, username: row.username, photo_url: row.photo_url }),
  content: row.content,
  created_at: row.created_at,
  is_edited: Boolean(row.updated_at),
  is_mine: row.user_id === meId,
});

/** Yorumları yalnızca gönderinin sahibi ve sahibinin arkadaşları görür ve yazar (Post.can_comment ile aynı kural). */
const canComment = (post, meId) => post.user_id === meId || areFriends(post.user_id, meId);

function findPostOr404(req) {
  const id = parseId(req.params.id);
  const post = id && postById.get(id);
  if (!post) throw notFoundError("Bu gönderi bulunamadı.");
  return post;
}

// GET /api/posts/:id/comments — eskiden yeniye; yorum izni yoksa boş liste
router.get("/posts/:id/comments", requireAuth, (req, res) => {
  const post = findPostOr404(req);
  if (!canComment(post, req.user.id)) return res.json({ data: [] });
  res.json({ data: commentsOfPost.all(post.id).map((row) => toComment(row, req.user.id)) });
});

const notFriend = () => new AppError(403, "NOT_FRIEND", "Yorumlar yalnızca arkadaşlara açık.");

/** Yorum metnini doğrular: 1–300 karakter (kırpıldıktan sonra), kötü kelime yok. */
function checkCommentContent(body) {
  const content = String(body?.content ?? "").trim();
  if (content.length < 1) throw validationError({ content: "Yorum yazmak için bir şeyler yazmalısın." });
  if (content.length > MAX_COMMENT_LENGTH) {
    throw validationError({ content: `Yorum en fazla ${MAX_COMMENT_LENGTH} karakter olabilir.` });
  }
  if (containsBadWord(content)) {
    throw new AppError(422, "INAPPROPRIATE_CONTENT",
      "Bu metinde uygun olmayan bir ifade var gibi görünüyor. Düzenleyip tekrar deneyebilirsin.");
  }
  return content;
}

// POST /api/posts/:id/comments — { content } (1–300) → 201 Comment
router.post("/posts/:id/comments", requireAuth, (req, res) => {
  const post = findPostOr404(req);
  if (!canComment(post, req.user.id)) throw notFriend();
  const content = checkCommentContent(req.body);
  const { lastInsertRowid } = insertComment.run(post.id, req.user.id, content);
  res.status(201).json({ data: toComment(commentWithAuthor.get(Number(lastInsertRowid)), req.user.id) });
});

/** Yorumu bulur; kişinin kendi yorumu değilse 403. */
function findOwnComment(req, forbiddenMessage) {
  const id = parseId(req.params.id);
  const comment = id && commentById.get(id);
  if (!comment) throw notFoundError("Bu yorum bulunamadı.");
  if (comment.user_id !== req.user.id) throw forbiddenError(forbiddenMessage);
  return comment;
}

// PATCH /api/comments/:id — { content }; kişi yalnızca kendi yorumunu düzenler, is_edited true olur.
// Gönderinin sahibiyle arkadaşlığı bittiyse yorumları artık göremediği için düzenleyemez de.
router.patch("/comments/:id", requireAuth, (req, res) => {
  const comment = findOwnComment(req, "Yalnızca kendi yorumunu düzenleyebilirsin.");
  if (!canComment(postById.get(comment.post_id), req.user.id)) throw notFriend();
  const content = checkCommentContent(req.body);
  updateComment.run(content, comment.id);
  res.json({ data: toComment(commentWithAuthor.get(comment.id), req.user.id) });
});

// DELETE /api/comments/:id — kişi yalnızca kendi yorumunu siler
router.delete("/comments/:id", requireAuth, (req, res) => {
  const comment = findOwnComment(req, "Yalnızca kendi yorumunu silebilirsin.");
  deleteComment.run(comment.id);
  res.status(204).end();
});

export default router;
