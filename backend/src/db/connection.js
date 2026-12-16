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

// SQLite'ın lower() fonksiyonu yalnızca İngilizce harfleri küçültür; arama "İ/ı, Ş/ş" gibi
// Türkçe harflerde de büyük/küçük harf duyarsız olsun diye Türkçe kurallı bir sürüm eklenir.
db.function("tr_lower", { deterministic: true }, (value) => String(value ?? "").toLocaleLowerCase("tr-TR"));

// Sorgularda kullanılan "şimdi": UTC, saniye hassasiyetinde ISO 8601 (2026-12-12T09:30:00Z)
export const NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%SZ','now')";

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
