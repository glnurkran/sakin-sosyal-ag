import { readFileSync, readdirSync } from "node:fs";
import { SEED_DEMO } from "../config.js";
import { clearUploads, moveInlineImages } from "../services/images.service.js";

const SCHEMA_FILE = new URL("./schema.sql", import.meta.url);
const SEED_DIR = new URL("./seed/", import.meta.url);

// seed/ altındaki "01-...js", "02-...js" dosyaları ada göre sırayla çalışır.
// Yeni demo verisi eklemek için bu klasöre "05-...js" gibi bir dosya koymak yeterlidir.
// 01 (hobiler) her ortamda gerekir; diğerleri demo kişileri ve gönderileridir, demo kapalıyken kurulmaz.
const REQUIRED_SEEDS = new Set(["01-hobiler.js"]);

function seedFiles(demo) {
  return readdirSync(SEED_DIR)
    .filter((name) => /^\d{2}-.+\.js$/.test(name))
    .filter((name) => demo || REQUIRED_SEEDS.has(name))
    .sort();
}

/** Tüm tabloları silip şemayı ve (demo açıksa) demo verisini baştan kurar. */
export async function resetDatabase(db, { demo = SEED_DEMO } = {}) {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
    .map((row) => row.name);

  db.pragma("foreign_keys = OFF");
  db.transaction(() => {
    for (const name of tables) db.exec(`DROP TABLE IF EXISTS "${name}"`);
  })();
  db.exec(readFileSync(SCHEMA_FILE, "utf8"));
  db.pragma("foreign_keys = ON");
  clearUploads(); // silinen kayıtların fotoğraf dosyaları da gider

  const seeded = [];
  for (const name of seedFiles(demo)) {
    const { seed } = await import(new URL(name, SEED_DIR).href);
    db.transaction(() => seed(db))();
    seeded.push(name);
  }
  return seeded;
}

/**
 * Veritabanı boşsa (ilk çalıştırma) şemayı ve demo verisini kurar.
 * Doluysa veriye dokunmaz; yalnızca sonradan eklenen sütun ve tabloları ekler (migrateDatabase).
 */
export async function ensureDatabase(db) {
  const hasUsers = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (hasUsers) {
    // Önce eski gömülü fotoğraflar dosyaya taşınır, sonra tablolar güncellenir (post_images bu yolları devralır)
    const moved = moveInlineImages(db);
    if (moved) console.log(`Veritabanındaki ${moved} fotoğraf dosyaya taşındı.`);
    migrateDatabase(db);
    return false;
  }
  await resetDatabase(db);
  return true;
}

const hasTable = (db, table) => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table));
const hasColumn = (db, table, column) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column);

/**
 * Var olan (gerçek veri içeren) bir veritabanını güncel şemaya getirir; hiçbir satırı silmez.
 * Her adım "zaten yapıldıysa atla" biçimindedir, bu yüzden her açılışta güvenle çalışır.
 * schema.sql'e yeni bir sütun ya da tablo eklendiğinde buraya da karşılığı eklenir.
 */
export function migrateDatabase(db) {
  const applied = [];
  db.transaction(() => {
    if (!hasColumn(db, "comments", "updated_at")) {
      db.exec("ALTER TABLE comments ADD COLUMN updated_at TEXT");
      applied.push("comments.updated_at");
    }
    if (!hasColumn(db, "users", "cover")) {
      db.exec("ALTER TABLE users ADD COLUMN cover TEXT NOT NULL DEFAULT 'yaprak'");
      applied.push("users.cover");
    }
    for (const column of ["link_url", "link_title", "link_image"]) {
      if (hasColumn(db, "posts", column)) continue;
      db.exec(`ALTER TABLE posts ADD COLUMN ${column} TEXT`);
      applied.push(`posts.${column}`);
    }
    if (!hasTable(db, "post_images")) {
      db.exec(`CREATE TABLE post_images (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        position   INTEGER NOT NULL,
        url        TEXT    NOT NULL,
        UNIQUE (post_id, position)
      )`);
      // Tek fotoğraflı eski gönderiler yeni tabloya ilk fotoğraf olarak taşınır
      db.exec("INSERT INTO post_images (post_id, position, url) SELECT id, 0, image_url FROM posts WHERE image_url IS NOT NULL AND image_url <> ''");
      db.exec("UPDATE posts SET image_url = NULL");
      applied.push("post_images");
    }
    if (!hasTable(db, "saved_posts")) {
      db.exec(`CREATE TABLE saved_posts (
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
        PRIMARY KEY (user_id, post_id)
      )`);
      applied.push("saved_posts");
    }
    if (!hasColumn(db, "comments", "parent_id")) {
      db.exec("ALTER TABLE comments ADD COLUMN parent_id INTEGER REFERENCES comments(id) ON DELETE CASCADE");
      applied.push("comments.parent_id");
    }
    if (!hasColumn(db, "comments", "reply_to_user_id")) {
      db.exec("ALTER TABLE comments ADD COLUMN reply_to_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL");
      applied.push("comments.reply_to_user_id");
    }
    if (!hasTable(db, "comment_likes")) {
      db.exec(`CREATE TABLE comment_likes (
        user_id    INTEGER NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
        comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
        created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
        PRIMARY KEY (user_id, comment_id)
      )`);
      applied.push("comment_likes");
    }
  })();
  return applied;
}
