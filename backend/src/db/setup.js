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

/** Veritabanı boşsa (ilk çalıştırma) şemayı ve demo verisini kurar; doluysa dokunmaz. */
export async function ensureDatabase(db) {
  const hasUsers = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (hasUsers) return false;
  await resetDatabase(db);
  return true;
}
