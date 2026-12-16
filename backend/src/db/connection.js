import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Göreli DB_PATH, komutun nereden çalıştırıldığına bakmadan backend/ klasörüne göre çözülür.
const BACKEND_DIR = fileURLToPath(new URL("../../", import.meta.url));

export const DB_FILE = resolve(BACKEND_DIR, process.env.DB_PATH || "./data/sakin.db");

mkdirSync(dirname(DB_FILE), { recursive: true });

export const db = new Database(DB_FILE);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

/**
 * İlk kullanıldığı anda hazırlanan sorgu. Modül yüklenirken tablolar henüz
 * kurulmamış olabilir (ilk çalıştırma); sorgu ancak çağrıldığında derlenir.
 */
export function stmt(sql) {
  let prepared = null;
  const get = () => (prepared ??= db.prepare(sql));
  return {
    get: (...args) => get().get(...args),
    all: (...args) => get().all(...args),
    run: (...args) => get().run(...args),
  };
}
