import { readFileSync, readdirSync } from "node:fs";

const SCHEMA_FILE = new URL("./schema.sql", import.meta.url);
const SEED_DIR = new URL("./seed/", import.meta.url);

// seed/ altındaki "01-...js", "02-...js" dosyaları ada göre sırayla çalışır.
// Yeni demo verisi eklemek için bu klasöre "03-...js" gibi bir dosya koymak yeterlidir.
function seedFiles() {
  return readdirSync(SEED_DIR)
    .filter((name) => /^\d{2}-.+\.js$/.test(name))
    .sort();
}

/** Tüm tabloları silip şemayı ve demo verisini baştan kurar. */
export async function resetDatabase(db) {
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

  const seeded = [];
  for (const name of seedFiles()) {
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
    if (!hasTable(db, "saved_posts")) {
      db.exec(`CREATE TABLE saved_posts (
        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
        PRIMARY KEY (user_id, post_id)
      )`);
      applied.push("saved_posts");
    }
  })();
  return applied;
}
