import { Router } from "express";
import { stmt } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { notFoundError } from "../middleware/errors.js";
import { friendsFeed, hobbyFeed, userPosts, savedPosts, toTryPosts, parsePage } from "../services/posts.service.js";
import { findUserByUsername } from "../services/users.service.js";

// /api altına bağlanır; bu yüzden requireAuth router'ın tamamına değil, her adrese ayrı konur
// (yoksa bilinmeyen /api adresleri 404 yerine 401 dönerdi).
const router = Router();

const hobbyBySlug = stmt("SELECT id FROM hobbies WHERE slug = ?");

// GET /api/feed/friends?page= — kabul edilmiş arkadaşların tüm hobilerdeki gönderileri (kendi gönderilerim hariç)
router.get("/feed/friends", requireAuth, (req, res) => {
  res.json({ data: friendsFeed(req.user.id, parsePage(req.query.page)) });
});

// GET /api/feed/hobby/:slug?page= — o hobideki herkesin gönderileri (benimkiler dahil)
router.get("/feed/hobby/:slug", requireAuth, (req, res) => {
  const hobby = hobbyBySlug.get(String(req.params.slug));
  if (!hobby) throw notFoundError("Bu hobi bulunamadı.");
  res.json({ data: hobbyFeed(hobby.id, req.user.id, parsePage(req.query.page)) });
});

// GET /api/users/:username/posts?page= — profildeki gönderiler
router.get("/users/:username/posts", requireAuth, (req, res) => {
  const user = findUserByUsername(req.params.username);
  if (!user) throw notFoundError("Bu kullanıcı bulunamadı.");
  res.json({ data: userPosts(user.id, req.user.id, parsePage(req.query.page)) });
});

// GET /api/saved?page= — kaydettiğim gönderiler, son kaydedilen en üstte (yalnızca ben görürüm)
router.get("/saved", requireAuth, (req, res) => {
  res.json({ data: savedPosts(req.user.id, parsePage(req.query.page)) });
});

// GET /api/to-try?page= — "Denemek istiyorum" dediğim gönderiler, son eklenen en üstte (yalnızca ben görürüm)
router.get("/to-try", requireAuth, (req, res) => {
  res.json({ data: toTryPosts(req.user.id, parsePage(req.query.page)) });
});

export default router;
