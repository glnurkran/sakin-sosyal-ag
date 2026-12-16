import { stmt } from "../db/connection.js";
import { unauthorizedError } from "./errors.js";

const findSessionUser = stmt("SELECT id, name, username FROM users WHERE id = ?");

/** Oturum açan kullanıcının id'sini oturuma yazar (kayıt ve girişte). */
export function startSession(req, userId) {
  return new Promise((resolve, reject) => {
    // Oturum sabitlemeye karşı girişte yeni oturum kimliği üretilir.
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.user_id = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

/**
 * Giriş gerektiren adreslerin önüne konur. Oturum yoksa ya da kullanıcı silinmişse
 * 401 UNAUTHORIZED; varsa req.user = { id, name, username }.
 */
export function requireAuth(req, res, next) {
  const userId = req.session?.user_id;
  const user = userId ? findSessionUser.get(userId) : null;
  if (!user) return next(unauthorizedError());
  req.user = user;
  next();
}
