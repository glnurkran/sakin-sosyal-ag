import express from "express";
import session from "express-session";
import { fileURLToPath } from "node:url";
import { SqliteSessionStore } from "./db/session-store.js";
import { apiNotFound, errorHandler } from "./middleware/errors.js";
import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from "./config.js";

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

// Profil fotoğrafı data URL olarak geldiği için varsayılan 100 KB yetmez (api-sozlesmesi.md, photo_url).
app.use("/api", express.json({ limit: "1mb" }));

app.use(session({
  name: SESSION_COOKIE,
  secret: process.env.SESSION_SECRET || "gelistirme-icin-gecici-anahtar",
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: SESSION_MAX_AGE_MS },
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

// Ön yüz aynı adresten dağıtılır; CORS gerekmez.
app.use(express.static(FRONTEND_DIR));

app.use(errorHandler);
