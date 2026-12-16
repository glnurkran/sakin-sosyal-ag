// express-session için SQLite deposu. Varsayılan bellek deposu sunucu her yeniden
// başladığında (node --watch her kayıtta yeniden başlatır) herkesi oturumdan düşürür;
// bu depo oturumları aynı veritabanı dosyasında tutar. Ek paket gerektirmez.
import session from "express-session";
import { db } from "./connection.js";

const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class SqliteSessionStore extends session.Store {
  #ensure() {
    // db:reset tüm tabloları sildiği için tablo her işlemde gerekirse yeniden açılır.
    db.exec(`CREATE TABLE IF NOT EXISTS sessions (
      sid     TEXT PRIMARY KEY,
      data    TEXT    NOT NULL,
      expires INTEGER NOT NULL
    )`);
  }

  #expiresAt(sess) {
    const expires = sess?.cookie?.expires;
    return expires ? new Date(expires).getTime() : Date.now() + DEFAULT_TTL_MS;
  }

  get(sid, callback) {
    try {
      this.#ensure();
      const row = db.prepare("SELECT data, expires FROM sessions WHERE sid = ?").get(sid);
      if (!row) return callback(null, null);
      if (row.expires <= Date.now()) {
        db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.data));
    } catch (err) {
      callback(err);
    }
  }

  set(sid, sess, callback) {
    try {
      this.#ensure();
      db.prepare(`
        INSERT INTO sessions (sid, data, expires) VALUES (?, ?, ?)
        ON CONFLICT(sid) DO UPDATE SET data = excluded.data, expires = excluded.expires
      `).run(sid, JSON.stringify(sess), this.#expiresAt(sess));
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  touch(sid, sess, callback) {
    try {
      this.#ensure();
      db.prepare("UPDATE sessions SET expires = ? WHERE sid = ?").run(this.#expiresAt(sess), sid);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  destroy(sid, callback) {
    try {
      this.#ensure();
      db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
      callback?.(null);
    } catch (err) {
      callback?.(err);
    }
  }

  /** Süresi dolmuş oturumları siler; sunucu açılırken bir kez çağrılır. */
  prune() {
    this.#ensure();
    db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
  }
}
