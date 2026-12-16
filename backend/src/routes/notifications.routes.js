import { Router } from "express";
import { stmt, NOW_SQL } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.use(requireAuth);

const hasIncomingRequest = stmt(`
  SELECT 1 FROM friendships WHERE receiver_id = ? AND status = 'bekliyor' LIMIT 1
`);

// Kullanıcının gönderilerine, son "görüldü" zamanından sonra başkasının yazdığı yorum var mı?
// (Gönderi nesnesindeki has_new_comments ile aynı hesap, gönderi bazında değil toplamda.)
const hasNewComment = stmt(`
  SELECT 1
  FROM comments c
  JOIN posts p ON p.id = c.post_id
  JOIN users me ON me.id = p.user_id
  WHERE p.user_id = @me
    AND c.user_id <> @me
    AND (me.last_seen_at IS NULL OR c.created_at > me.last_seen_at)
  LIMIT 1
`);
const markSeen = stmt(`UPDATE users SET last_seen_at = ${NOW_SQL} WHERE id = ?`);

// GET /api/notifications/dot — sayı değil, yalnızca var/yok
router.get("/dot", (req, res) => {
  res.json({
    data: {
      requests: Boolean(hasIncomingRequest.get(req.user.id)),
      comments: Boolean(hasNewComment.get({ me: req.user.id })),
    },
  });
});

// POST /api/notifications/seen — last_seen_at = şimdi
router.post("/seen", (req, res) => {
  markSeen.run(req.user.id);
  res.status(204).end();
});

export default router;
