import { Router } from "express";
import { stmt, NOW_SQL } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { toUserSummary } from "../utils/serialize.js";
import { NOTIFICATION_DAYS, NOTIFICATION_LIMIT } from "../config.js";

const router = Router();
router.use(requireAuth);

const EXCERPT_LENGTH = 80;

const lastSeenOf = stmt("SELECT last_seen_at FROM users WHERE id = ?");

const hasIncomingRequest = stmt(`
  SELECT 1 FROM friendships WHERE receiver_id = ? AND status = 'bekliyor' LIMIT 1
`);

// Son "görüldü" zamanından sonra, kullanıcının gönderilerine başkasının yazdığı yorum ya da
// kullanıcının bir yorumuna verilen yanıt var mı? (Gönderilerdeki has_new_comments toplamda.)
const hasNewComment = stmt(`
  SELECT 1
  FROM comments c
  JOIN posts p ON p.id = c.post_id
  JOIN users me ON me.id = @me
  WHERE (p.user_id = @me OR c.reply_to_user_id = @me)
    AND c.user_id <> @me
    AND (me.last_seen_at IS NULL OR c.created_at > me.last_seen_at)
  LIMIT 1
`);

// Gönderdiğim bir istek, son "görüldü" zamanımdan sonra kabul edildi mi?
const hasNewAccept = stmt(`
  SELECT 1
  FROM friendships f
  JOIN users me ON me.id = f.sender_id
  WHERE f.sender_id = @me AND f.status = 'kabul' AND f.updated_at IS NOT NULL
    AND (me.last_seen_at IS NULL OR f.updated_at > me.last_seen_at)
  LIMIT 1
`);

// Gönderilerime, son "görüldü" zamanından sonra başkası tepki verdi mi?
const hasNewReaction = stmt(`
  SELECT 1
  FROM reactions r
  JOIN posts p ON p.id = r.post_id
  JOIN users me ON me.id = p.user_id
  WHERE p.user_id = @me AND r.user_id <> @me
    AND (me.last_seen_at IS NULL OR r.created_at > me.last_seen_at)
  LIMIT 1
`);

const markSeen = stmt(`UPDATE users SET last_seen_at = ${NOW_SQL} WHERE id = ?`);

// Bildirimler ayrı bir tabloda tutulmaz; var olan kayıtlardan üretilir:
//  istek: bana gelen arkadaşlık istekleri (bekleyen ve kabul ettiklerim; kabul edince listeden düşmez)
//  kabul: gönderdiğim ve kabul edilen istekler (kabul zamanıyla)
//  yorum: başkalarının benim gönderilerime yazdığı yorumlar (bana verilen yanıtlar hariç; onlar "yanit")
//  yanit: başkalarının benim yorumlarıma verdiği yanıtlar (kimin gönderisinde olursa olsun)
//  tepki: başkalarının benim gönderilerime verdiği tepkiler (türü değişirse aynı bildirim yeni türle görünür)
const notificationsStmt = stmt(`
  SELECT * FROM (
    SELECT 'istek' AS type, f.id AS ref_id, f.created_at AS created_at,
           u.id AS user_id, u.name, u.username, u.photo_url, NULL AS post_id, NULL AS excerpt,
           f.status AS request_status, NULL AS reaction_type
    FROM friendships f JOIN users u ON u.id = f.sender_id
    WHERE f.receiver_id = @me AND f.status IN ('bekliyor', 'kabul')

    UNION ALL
    SELECT 'kabul', f.id, f.updated_at,
           u.id, u.name, u.username, u.photo_url, NULL, NULL, NULL, NULL
    FROM friendships f JOIN users u ON u.id = f.receiver_id
    WHERE f.sender_id = @me AND f.status = 'kabul' AND f.updated_at IS NOT NULL

    UNION ALL
    SELECT 'yorum', c.id, c.created_at,
           u.id, u.name, u.username, u.photo_url, p.id, substr(c.content, 1, @excerpt), NULL, NULL
    FROM comments c
    JOIN posts p ON p.id = c.post_id
    JOIN users u ON u.id = c.user_id
    WHERE p.user_id = @me AND c.user_id <> @me
      AND (c.reply_to_user_id IS NULL OR c.reply_to_user_id <> @me)

    UNION ALL
    SELECT 'yanit', c.id, c.created_at,
           u.id, u.name, u.username, u.photo_url, c.post_id, substr(c.content, 1, @excerpt), NULL, NULL
    FROM comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.reply_to_user_id = @me AND c.user_id <> @me

    UNION ALL
    SELECT 'tepki', r.id, r.created_at,
           u.id, u.name, u.username, u.photo_url, p.id, substr(p.content, 1, @excerpt), NULL, r.type
    FROM reactions r
    JOIN posts p ON p.id = r.post_id
    JOIN users u ON u.id = r.user_id
    WHERE p.user_id = @me AND r.user_id <> @me
  )
  WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%SZ', 'now', @since)
  ORDER BY created_at DESC, ref_id DESC
  LIMIT @limit
`);

// GET /api/notifications/dot — sayı değil, yalnızca var/yok
router.get("/dot", (req, res) => {
  const me = req.user.id;
  res.json({
    data: {
      requests: Boolean(hasIncomingRequest.get(me)),
      comments: Boolean(hasNewComment.get({ me })),
      accepted: Boolean(hasNewAccept.get({ me })),
      reactions: Boolean(hasNewReaction.get({ me })),
    },
  });
});

// GET /api/notifications — son 30 günün bildirimleri, yeniden eskiye, en fazla 50; sayı dönmez
router.get("/", (req, res) => {
  const me = req.user.id;
  const lastSeen = lastSeenOf.get(me)?.last_seen_at ?? null;
  const rows = notificationsStmt.all({
    me,
    excerpt: EXCERPT_LENGTH,
    since: `-${NOTIFICATION_DAYS} days`,
    limit: NOTIFICATION_LIMIT,
  });
  res.json({
    data: rows.map((row) => ({
      id: `${row.type}-${row.ref_id}`,
      type: row.type,
      user: toUserSummary({ id: row.user_id, name: row.name, username: row.username, photo_url: row.photo_url }),
      created_at: row.created_at,
      is_new: lastSeen === null || row.created_at > lastSeen,
      post_id: row.post_id ?? null,
      excerpt: row.excerpt ?? null,
      request_status: row.request_status ?? null,
      reaction_type: row.reaction_type ?? null,
    })),
  });
});

// POST /api/notifications/seen — last_seen_at = şimdi
router.post("/seen", (req, res) => {
  markSeen.run(req.user.id);
  res.status(204).end();
});

export default router;
