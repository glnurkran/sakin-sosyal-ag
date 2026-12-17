// Fotoğraflar (profil ve gönderi) veritabanında değil, dosya olarak saklanır.
// İstemci görseli eskisi gibi data URL olarak gönderir; sunucu baytların gerçekten JPEG/PNG/WEBP
// olduğunu dosya imzasından kontrol eder, tahmin edilemez adlı bir dosyaya yazar ve veritabanına
// yalnızca "/uploads/<32 hex>.jpg" yolunu kaydeder. Yanıtlar küçülür; tarayıcı aynı dosyayı bir kez indirir.
import { mkdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Klasör, veritabanı dosyasının yanında ve ona özeldir: data/sakin.db → data/sakin-uploads,
// data/canli.db → data/canli-uploads. Böylece geliştirme ve canlı ortamın fotoğrafları karışmaz.
// (Veritabanını açmadan hesaplanır; connection.js ile aynı DB_PATH kuralı.)
const BACKEND_DIR = fileURLToPath(new URL("../../", import.meta.url));
const DB_FILE = resolve(BACKEND_DIR, process.env.DB_PATH || "./data/sakin.db");
export const UPLOADS_DIR = join(dirname(DB_FILE), `${basename(DB_FILE, extname(DB_FILE))}-uploads`);
export const UPLOADS_PREFIX = "/uploads/";

const STORED_URL = /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/;
const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const EXTENSIONS = { jpeg: "jpg", png: "png", webp: "webp" };
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Dosyanın ilk baytları türünü söyler; uzantıya ya da istemcinin beyanına güvenilmez.
const SIGNATURES = {
  jpeg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.length > 8 && b.subarray(0, 8).equals(PNG_SIGNATURE),
  webp: (b) => b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP",
};

/** "/uploads/…" biçiminde, bu sunucunun kaydettiği bir dosya yolu mu? */
export const isStoredUrl = (value) => typeof value === "string" && STORED_URL.test(value);

export const isDataUrl = (value) => typeof value === "string" && value.startsWith("data:");

/**
 * data URL'yi dosyaya yazar ve "/uploads/<ad>" yolunu döndürür.
 * Biçim ya da dosya imzası tutmazsa null döner (hiçbir şey yazılmaz).
 */
export function storeDataUrl(dataUrl) {
  const match = DATA_URL.exec(dataUrl);
  if (!match) return null;
  const [, type, base64] = match;
  const bytes = Buffer.from(base64, "base64");
  if (!SIGNATURES[type](bytes)) return null;
  mkdirSync(UPLOADS_DIR, { recursive: true });
  const name = `${randomBytes(16).toString("hex")}.${EXTENSIONS[type]}`;
  writeFileSync(join(UPLOADS_DIR, name), bytes, { flag: "wx" });
  return UPLOADS_PREFIX + name;
}

/**
 * Doğrulanmış bir görsel değerini kaydedilecek değere çevirir: data URL dosyaya yazılır,
 * bağlantı ya da null olduğu gibi kalır. { value } ya da imza tutmazsa { error } döner.
 */
export function persistImage(value) {
  if (!isDataUrl(value)) return { value };
  const stored = storeDataUrl(value);
  return stored ? { value: stored } : { error: "Bu fotoğraf okunamadı. Başka bir görsel seçebilirsin." };
}

/** Bu sunucunun kaydettiği bir dosyayı siler; başka bir değer (bağlantı, null) ise bir şey yapmaz. */
export function removeStored(url) {
  if (!isStoredUrl(url)) return;
  try {
    unlinkSync(join(UPLOADS_DIR, url.slice(UPLOADS_PREFIX.length)));
  } catch {
    /* dosya zaten yoksa sorun değil */
  }
}

/** Veritabanı sıfırlanırken fotoğraf klasörü de boşaltılır. */
export function clearUploads() {
  rmSync(UPLOADS_DIR, { recursive: true, force: true });
}

/**
 * Eski sürümde veritabanına gömülmüş data URL fotoğraflarını dosyaya taşır (veri silmeden).
 * Sunucu her açılışta çalıştırır; taşınacak bir şey yoksa bir şey yapmaz. Taşınan sayıyı döndürür.
 */
export function moveInlineImages(db) {
  let moved = 0;
  const targets = [
    { table: "users", column: "photo_url" },
    { table: "posts", column: "image_url" },
  ];
  for (const { table, column } of targets) {
    const rows = db.prepare(`SELECT id, ${column} AS value FROM ${table} WHERE ${column} LIKE 'data:%'`).all();
    const update = db.prepare(`UPDATE ${table} SET ${column} = ? WHERE id = ?`);
    for (const row of rows) {
      // İmzası tutmayan eski bir değer okunamaz; boşaltılır ki ekranda kırık görsel çıkmasın.
      update.run(storeDataUrl(row.value), row.id);
      moved += 1;
    }
  }
  return moved;
}
