import { Router } from "express";
import { asyncHandler, unauthorizedError } from "../middleware/errors.js";
import { requireAuth, startSession } from "../middleware/auth.js";
import { registerUser, verifyLogin, getUserById } from "../services/auth.service.js";
import { toMe } from "../utils/serialize.js";
import { SESSION_COOKIE } from "../config.js";

const router = Router();

// POST /api/auth/register — 201 Me, oturum açılır
router.post("/register", asyncHandler(async (req, res) => {
  const user = await registerUser(req.body ?? {});
  await startSession(req, user.id);
  res.status(201).json({ data: toMe(user) });
}));

// POST /api/auth/login — 200 Me
router.post("/login", asyncHandler(async (req, res) => {
  const user = await verifyLogin(req.body ?? {});
  await startSession(req, user.id);
  res.json({ data: toMe(user) });
}));

// POST /api/auth/logout — 204, oturum yoksa da 204
router.post("/logout", (req, res, next) => {
  req.session.destroy((err) => {
    if (err) return next(err);
    res.clearCookie(SESSION_COOKIE);
    res.status(204).end();
  });
});

// GET /api/auth/me — 200 Me
router.get("/me", requireAuth, (req, res, next) => {
  const user = getUserById(req.user.id);
  if (!user) return next(unauthorizedError());
  res.json({ data: toMe(user) });
});

export default router;
