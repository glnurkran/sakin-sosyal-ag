import { Router } from "express";
import { stmt } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { notFoundError, validationError } from "../middleware/errors.js";

// Şikayet yalnızca kaydedilir; içerik gizlenmez (admin paneli yok, rehber 7. bölüm).
const router = Router();
router.use(requireAuth);

const MAX_REASON_LENGTH = 300;

const postExists = stmt("SELECT 1 FROM posts WHERE id = ?");
const commentExists = stmt("SELECT 1 FROM comments WHERE id = ?");
const insertReport = stmt("INSERT INTO reports (reporter_id, post_id, comment_id, reason) VALUES (?, ?, ?, ?)");

const parseOptionalId = (value) => {
  if (value === undefined || value === null || value === "") return null;
  return /^\d+$/.test(String(value)) ? Number(value) : NaN;
};

// POST /api/reports — { post_id } ya da { comment_id }, isteğe bağlı reason → 201 { id }
router.post("/", (req, res) => {
  const body = req.body ?? {};
  const postId = parseOptionalId(body.post_id);
  const commentId = parseOptionalId(body.comment_id);
  if ((postId === null) === (commentId === null)) {
    throw validationError({ post_id: "Bir gönderi ya da bir yorum seçmelisin." });
  }
  const reason = String(body.reason ?? "").trim().slice(0, MAX_REASON_LENGTH);

  if (postId !== null && !(Number.isInteger(postId) && postExists.get(postId))) {
    throw notFoundError("Bu gönderi bulunamadı.");
  }
  if (commentId !== null && !(Number.isInteger(commentId) && commentExists.get(commentId))) {
    throw notFoundError("Bu yorum bulunamadı.");
  }

  const { lastInsertRowid } = insertReport.run(req.user.id, postId, commentId, reason);
  res.status(201).json({ data: { id: Number(lastInsertRowid) } });
});

export default router;
