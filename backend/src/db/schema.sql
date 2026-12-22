PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  username      TEXT    NOT NULL UNIQUE,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  bio           TEXT    NOT NULL DEFAULT '',
  photo_url     TEXT,
  cover         TEXT    NOT NULL DEFAULT 'yaprak', -- profil kapağı deseni (config.js, COVERS)
  created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  last_seen_at  TEXT
);

CREATE TABLE hobbies (
  id   INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

CREATE TABLE user_hobbies (
  user_id  INTEGER NOT NULL REFERENCES users(id)   ON DELETE CASCADE,
  hobby_id INTEGER NOT NULL REFERENCES hobbies(id),
  PRIMARY KEY (user_id, hobby_id)
);

CREATE TABLE friendships (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT    NOT NULL DEFAULT 'bekliyor'
              CHECK (status IN ('bekliyor','kabul','red')),
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at  TEXT,
  CHECK (sender_id <> receiver_id),
  UNIQUE (sender_id, receiver_id)
);

CREATE TABLE posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  hobby_id   INTEGER NOT NULL REFERENCES hobbies(id),
  content    TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 500),
  image_url  TEXT,   -- eski tek fotoğraf alanı; artık kullanılmaz, fotoğraflar post_images'ta
  link_url   TEXT,   -- metindeki Spotify bağlantısı; adı ve kapağı paylaşılırken bir kez alınır
  link_title TEXT,
  link_image TEXT,   -- /uploads/... (kapak resmi bizde saklanır)
  is_edited  INTEGER NOT NULL DEFAULT 0 CHECK (is_edited IN (0,1)),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT
);
CREATE INDEX idx_posts_created ON posts (created_at DESC);
CREATE INDEX idx_posts_hobby   ON posts (hobby_id, created_at DESC);

-- Gönderi fotoğrafları (en fazla 4), position sırasıyla gösterilir
CREATE TABLE post_images (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  url        TEXT    NOT NULL,
  UNIQUE (post_id, position)
);

CREATE TABLE reactions (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT    NOT NULL
             CHECK (type IN ('onerdim','ilham_aldim','denemek_istiyorum')),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (post_id, user_id)
);

CREATE TABLE comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT    NOT NULL CHECK (length(content) BETWEEN 1 AND 300),
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT,
  -- Yanıt: tek seviye; parent_id en üstteki yorum, reply_to_user_id yanıtlanan kişi (bildirim bu kişiye gider)
  parent_id        INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  reply_to_user_id INTEGER REFERENCES users(id)    ON DELETE SET NULL
);

-- Yorum beğenileri: sayıyı yalnızca yorumun sahibi görür
CREATE TABLE comment_likes (
  user_id    INTEGER NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (user_id, comment_id)
);

CREATE TABLE saved_posts (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id     INTEGER REFERENCES posts(id)    ON DELETE CASCADE,
  comment_id  INTEGER REFERENCES comments(id) ON DELETE CASCADE,
  reason      TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  CHECK ((post_id IS NULL) <> (comment_id IS NULL))
);
