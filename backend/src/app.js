import express from "express";
import session from "express-session";
import { fileURLToPath } from "node:url";
import { SqliteSessionStore } from "./db/session-store.js";
import { UPLOADS_DIR } from "./services/images.service.js";
import { apiNotFound, errorHandler } from "./middleware/errors.js";
import { createFrontend } from "./middleware/frontend.js";
import { securityHeaders } from "./middleware/security.js";
import { PUBLIC_MODE, SESSION_COOKIE, SESSION_MAX_AGE_MS } from "./config.js";

import authRoutes from "./routes/auth.routes.js";
import usersRoutes from "./routes/users.routes.js";
import friendsRoutes from "./routes/friends.routes.js";
import hobbiesRoutes from "./routes/hobbies.routes.js";
import notificationsRoutes from "./routes/notifications.routes.js";
import postsRoutes from "./routes/posts.routes.js";
import feedRoutes from "./routes/feed.routes.js";
import commentsRoutes from "./routes/comments.routes.js";
import reportsRoutes from "./routes/reports.routes.js";

const FRONTEND_DIR = fileURLToPath(new URL("../../frontend", import.meta.url));

export const sessionStore = new SqliteSessionStore();

export const app = express();

app.disable("x-powered-by");

// Herkese açık modda uygulama bir tünel/ters vekil (HTTPS) arkasında çalışır:
// gerçek istemci IP'si ve https bilgisi X-Forwarded-* başlıklarından okunur.
if (PUBLIC_MODE) app.set("trust proxy", 1);

app.use(securityHeaders);

// Fotoğraflar data URL olarak gelir: gönderide en fazla 4 × 700 000 karakter, bu yüzden varsayılan 100 KB yetmez.
app.use("/api", express.json({ limit: "3mb" }));

// Oturum yalnızca API için okunur; sayfa, stil ve betik dosyaları veritabanına uğramaz.
app.use("/api", session({
  name: SESSION_COOKIE,
  secret: process.env.SESSION_SECRET || "gelistirme-icin-gecici-anahtar",
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  // "auto": HTTPS üzerinden gelen istekte çerez Secure olur (tünel), yerel http'de olmaz
  cookie: { httpOnly: true, sameSite: "lax", maxAge: SESSION_MAX_AGE_MS, secure: PUBLIC_MODE ? "auto" : false },
}));

// API yanıtları önbelleğe alınmaz; her istek güncel veriyi görür.
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

app.use("/api/auth", authRoutes);
app.use("/api/hobbies", hobbiesRoutes);
app.use("/api/users", usersRoutes);
app.use("/api/friends", friendsRoutes);
app.use("/api/notifications", notificationsRoutes);
app.use("/api/posts", postsRoutes);
app.use("/api/reports", reportsRoutes);
// Bu ikisi tam yol yazar: /feed/..., /users/:username/posts, /posts/:id/comments, /comments/:id
app.use("/api", feedRoutes);
app.use("/api", commentsRoutes);

app.use("/api", apiNotFound);

// Yüklenen fotoğraflar: adları rastgele ve içerikleri değişmez, bu yüzden tarayıcı bir yıl saklayabilir.
// Klasörde olmayan dosya 404 döner (ön yüz klasörüne düşmez).
app.use("/uploads", express.static(UPLOADS_DIR, {
  immutable: true,
  maxAge: "365d",
  index: false,
  dotfiles: "deny",
  fallthrough: false,
}));

// Ön yüz aynı adresten dağıtılır; CORS gerekmez.
app.use(createFrontend(FRONTEND_DIR));

app.use(errorHandler);
