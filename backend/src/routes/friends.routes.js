import { Router } from "express";
import { db, stmt, NOW_SQL } from "../db/connection.js";
import { requireAuth } from "../middleware/auth.js";
import { AppError, forbiddenError, notFoundError } from "../middleware/errors.js";
import { findUserById, friendshipBetween } from "../services/users.service.js";
import { toUserSummary } from "../utils/serialize.js";

const router = Router();
router.use(requireAuth);

const friendsStmt = stmt(`
  SELECT u.* FROM friendships f
  JOIN users u ON u.id = CASE WHEN f.sender_id = @me THEN f.receiver_id ELSE f.sender_id END
  WHERE f.status = 'kabul' AND (f.sender_id = @me OR f.receiver_id = @me)
`);
const incomingStmt = stmt(`
  SELECT f.id, f.created_at, u.id AS user_id, u.name, u.username, u.photo_url
  FROM friendships f JOIN users u ON u.id = f.sender_id
  WHERE f.receiver_id = ? AND f.status = 'bekliyor'
  ORDER BY f.created_at DESC, f.id DESC
`);
const requestById = stmt("SELECT * FROM friendships WHERE id = ?");
const insertRequest = stmt("INSERT INTO friendships (sender_id, receiver_id) VALUES (?, ?)");
const setStatus = stmt(`UPDATE friendships SET status = ?, updated_at = ${NOW_SQL} WHERE id = ?`);
const deleteFriendship = stmt("DELETE FROM friendships WHERE id = ?");

const requestNotFound = () => notFoundError("Bu istek bulunamadı.");
const parseId = (value) => (/^\d+$/.test(String(value)) ? Number(value) : null);

// GET /api/friends — [UserSummary], ada göre A–Z (Türkçe sıralama)
router.get("/", (req, res) => {
  const friends = friendsStmt.all({ me: req.user.id })
    .sort((a, b) => a.name.localeCompare(b.name, "tr"))
    .map(toUserSummary);
  res.json({ data: friends });
});

// GET /api/friends/requests — gelen ve bekleyen istekler, [FriendRequest]
router.get("/requests", (req, res) => {
  const rows = incomingStmt.all(req.user.id);
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      user: toUserSummary({ id: r.user_id, name: r.name, username: r.username, photo_url: r.photo_url }),
      created_at: r.created_at,
    })),
  });
});

// POST /api/friends/requests — { receiver_id } → 201 { id }
router.post("/requests", (req, res) => {
  const meId = req.user.id;
  const receiverId = parseId(req.body?.receiver_id);
  if (receiverId === meId) throw new AppError(422, "SELF_REQUEST", "Kendine arkadaşlık isteği gönderemezsin.");
  if (!receiverId || !findUserById(receiverId)) throw notFoundError("Bu kullanıcı bulunamadı.");

  const id = db.transaction(() => {
    const existing = friendshipBetween(meId, receiverId);
    if (existing) {
      // Karşı taraf bana zaten istek göndermişse yeni kayıt açılmaz; onun isteği kabul edilmiş sayılır.
      if (existing.sender_id === receiverId && existing.status === "bekliyor") {
        setStatus.run("kabul", existing.id);
        return existing.id;
      }
      // Daha önce benim reddettiğim kişiye şimdi ben istek gönderiyorsam eski kayıt kalkar.
      if (existing.sender_id === receiverId && existing.status === "red") {
        deleteFriendship.run(existing.id);
      } else {
        // Zaten arkadaşız, isteğim bekliyor ya da isteğim reddedildi (tekrar istek atılamaz).
        throw new AppError(409, "ALREADY_EXISTS",
          existing.status === "kabul" ? "Zaten arkadaşsınız." : "Bu kişiye daha önce istek gönderdin.");
      }
    }
    return Number(insertRequest.run(meId, receiverId).lastInsertRowid);
  })();

  res.status(201).json({ data: { id } });
});

function respond(status) {
  return (req, res) => {
    const id = parseId(req.params.id);
    const request = id && requestById.get(id);
    if (!request || request.status !== "bekliyor") throw requestNotFound();
    if (request.receiver_id !== req.user.id) throw forbiddenError();
    setStatus.run(status, request.id);
    res.status(204).end();
  };
}

// POST /api/friends/requests/:id/accept ve /reject — yalnızca isteği alan kişi
router.post("/requests/:id/accept", respond("kabul"));
router.post("/requests/:id/reject", respond("red"));

// DELETE /api/friends/requests/:id — gönderen kişi bekleyen isteğini geri çeker
router.delete("/requests/:id", (req, res) => {
  const id = parseId(req.params.id);
  const request = id && requestById.get(id);
  if (!request || request.status !== "bekliyor") throw requestNotFound();
  if (request.sender_id !== req.user.id) throw forbiddenError();
  deleteFriendship.run(request.id);
  res.status(204).end();
});

// DELETE /api/friends/:userId — arkadaşlıktan çıkar (kayıt silinir)
router.delete("/:userId", (req, res) => {
  const otherId = parseId(req.params.userId);
  const friendship = otherId && friendshipBetween(req.user.id, otherId);
  if (!friendship || friendship.status !== "kabul") throw notFoundError("Bu kişiyle arkadaş değilsiniz.");
  deleteFriendship.run(friendship.id);
  res.status(204).end();
});

export default router;
