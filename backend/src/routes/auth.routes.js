import { Router } from "express";
import { asyncHandler, unauthorizedError } from "../middleware/errors.js";
import { requireAuth, startSession } from "../middleware/auth.js";
import { registerUser, verifyLogin, getUserById } from "../services/auth.service.js";
import { toMe } from "../utils/serialize.js";
import { INVITE_CODE, LOGIN_FAIL_LIMIT, LOGIN_FAIL_WINDOW_MS, PUBLIC_MODE, REGISTER_LIMIT, REGISTER_WINDOW_MS, SEED_DEMO, SESSION_COOKIE } from "../config.js";
import { createLimiter, tooManyRequests } from "../middleware/security.js";

const router = Router();

// Hatalı girişler ve kayıt denemeleri IP başına sınırlanır (şifre deneme saldırısına karşı)
const loginFailures = createLimiter({ max: LOGIN_FAIL_LIMIT, windowMs: LOGIN_FAIL_WINDOW_MS });
const registrations = createLimiter({ max: REGISTER_LIMIT, windowMs: REGISTER_WINDOW_MS });

// GET /api/auth/options — giriş ekranının bilmesi gerekenler (oturum gerekmez)
router.get("/options", (req, res) => {
  res.json({ data: { invite_required: Boolean(INVITE_CODE), demo: SEED_DEMO && !PUBLIC_MODE } });
});

// POST /api/auth/register — 201 Me, oturum açılır
router.post("/register", asyncHandler(async (req, res) => {
  const wait = registrations.blocked(req.ip);
  if (wait) throw tooManyRequests(res, wait);
  registrations.hit(req.ip);
  const user = await registerUser(req.body ?? {});
  await startSession(req, user.id);
  res.status(201).json({ data: toMe(user) });
}));

// POST /api/auth/login — 200 Me
router.post("/login", asyncHandler(async (req, res) => {
  const wait = loginFailures.blocked(req.ip);
  if (wait) throw tooManyRequests(res, wait);
  let user;
  try {
    user = await verifyLogin(req.body ?? {});
  } catch (err) {
    if (err.code === "INVALID_CREDENTIALS") loginFailures.hit(req.ip);
    throw err;
  }
  loginFailures.clear(req.ip);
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
