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
const commentById = stmt("SELECT id, user_id, post_id, parent_id, content FROM comments WHERE id = ?");
// @me: isteyen kişi (beğendi mi?). Beğeni sayısı her satırda hesaplanır; yalnızca yorumun sahibine döner.
const COMMENT_SELECT = `
  SELECT c.id, c.content, c.created_at, c.updated_at, c.user_id, c.parent_id,
         u.name, u.username, u.photo_url,
         r.id AS reply_to_id, r.name AS reply_to_name, r.username AS reply_to_username, r.photo_url AS reply_to_photo,
         (SELECT COUNT(*) FROM comment_likes l WHERE l.comment_id = c.id) AS like_count,
         EXISTS (SELECT 1 FROM comment_likes l WHERE l.comment_id = c.id AND l.user_id = @me) AS liked_by_me
  FROM comments c
  JOIN users u ON u.id = c.user_id
  LEFT JOIN users r ON r.id = c.reply_to_user_id
`;
const commentsOfPost = stmt(`${COMMENT_SELECT} WHERE c.post_id = @post ORDER BY c.created_at ASC, c.id ASC`);
const commentWithAuthor = stmt(`${COMMENT_SELECT} WHERE c.id = @id`);
const insertComment = stmt("INSERT INTO comments (post_id, user_id, content, parent_id, reply_to_user_id) VALUES (?, ?, ?, ?, ?)");
const insertLike = stmt("INSERT OR IGNORE INTO comment_likes (user_id, comment_id) VALUES (?, ?)");
const deleteLike = stmt("DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?");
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
  parent_id: row.parent_id ?? null,
  reply_to: row.reply_to_id
    ? toUserSummary({ id: row.reply_to_id, name: row.reply_to_name, username: row.reply_to_username, photo_url: row.reply_to_photo })
    : null,
  liked_by_me: Boolean(row.liked_by_me),
  // Beğeni sayısı yalnızca yorumun sahibine (tepki sayılarıyla aynı ilke)
  like_count: row.user_id === meId ? row.like_count : null,
});

const commentFor = (id, meId) => toComment(commentWithAuthor.get({ id, me: meId }), meId);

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
  res.json({ data: commentsOfPost.all({ post: post.id, me: req.user.id }).map((row) => toComment(row, req.user.id)) });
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

/**
 * Yanıtlanan yorumu bulur. Yanıtlar tek seviyedir: bir yanıta yanıt verilirse yeni yorum yine en üstteki
 * yoruma bağlanır, ama bildirim yanıtlanan kişiye gider.
 */
function findReplyTarget(body, post) {
  if (body?.parent_id === undefined || body?.parent_id === null) return { parentId: null, replyToUserId: null };
  const id = parseId(body.parent_id);
  const parent = id && commentById.get(id);
  if (!parent || parent.post_id !== post.id) {
    throw validationError({ parent_id: "Yanıtlamak istediğin yorum bulunamadı; silinmiş olabilir." });
  }
  return { parentId: parent.parent_id ?? parent.id, replyToUserId: parent.user_id };
}

// POST /api/posts/:id/comments — { content (1–300), parent_id? } → 201 Comment
router.post("/posts/:id/comments", requireAuth, (req, res) => {
  const post = findPostOr404(req);
  if (!canComment(post, req.user.id)) throw notFriend();
  const content = checkCommentContent(req.body);
  const { parentId, replyToUserId } = findReplyTarget(req.body, post);
  const { lastInsertRowid } = insertComment.run(post.id, req.user.id, content, parentId, replyToUserId);
  res.status(201).json({ data: commentFor(Number(lastInsertRowid), req.user.id) });
});

/** Beğenilecek yorumu bulur; yorumları göremeyen kişi beğenemez. */
function findVisibleComment(req) {
  const id = parseId(req.params.id);
  const comment = id && commentById.get(id);
  if (!comment) throw notFoundError("Bu yorum bulunamadı.");
  if (!canComment(postById.get(comment.post_id), req.user.id)) throw notFriend();
  return comment;
}

// PUT /api/comments/:id/like — beğen (tekrar basmak bir şey değiştirmez) → 200 Comment
router.put("/comments/:id/like", requireAuth, (req, res) => {
  const comment = findVisibleComment(req);
  insertLike.run(req.user.id, comment.id);
  res.json({ data: commentFor(comment.id, req.user.id) });
});

// DELETE /api/comments/:id/like — beğeniyi geri al → 200 Comment
router.delete("/comments/:id/like", requireAuth, (req, res) => {
  const comment = findVisibleComment(req);
  deleteLike.run(req.user.id, comment.id);
  res.json({ data: commentFor(comment.id, req.user.id) });
});

/** Yorumu bulur; kişinin kendi yorumu değilse 403. */
function findOwnComment(req, forbiddenMessage) {
  const id = parseId(req.params.id);
  const comment = id && commentById.get(id);
  if (!comment) throw notFoundError("Bu yorum bulunamadı.");
  if (comment.user_id !== req.user.id) throw forbiddenError(forbiddenMessage);
  return comment;
}

// PATCH /api/comments/:id — { content }; kişi yalnızca kendi yorumunu düzenler; metin değiştiyse is_edited true olur.
// Gönderinin sahibiyle arkadaşlığı bittiyse yorumları artık göremediği için düzenleyemez de.
router.patch("/comments/:id", requireAuth, (req, res) => {
  const comment = findOwnComment(req, "Yalnızca kendi yorumunu düzenleyebilirsin.");
  if (!canComment(postById.get(comment.post_id), req.user.id)) throw notFriend();
  const content = checkCommentContent(req.body);
  if (content !== comment.content) updateComment.run(content, comment.id);
  res.json({ data: commentFor(comment.id, req.user.id) });
});

// DELETE /api/comments/:id — yorumun yazarı ya da gönderinin sahibi siler; en üstteki yorum silinince yanıtları da silinir
router.delete("/comments/:id", requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  const comment = id && commentById.get(id);
  if (!comment) throw notFoundError("Bu yorum bulunamadı.");
  const ownsPost = postById.get(comment.post_id).user_id === req.user.id;
  if (comment.user_id !== req.user.id && !ownsPost) {
    throw forbiddenError("Yalnızca kendi yorumunu ya da kendi gönderindeki yorumları silebilirsin.");
  }
  deleteComment.run(comment.id);
  res.status(204).end();
});

export default router;
