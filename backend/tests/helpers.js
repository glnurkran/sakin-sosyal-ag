// Testler için ortak yardımcılar: geçici veritabanı, rastgele portta sunucu ve çerezli istemci.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Her test dosyası kendi geçici veritabanıyla çalışır; gerçek data/sakin.db'ye dokunulmaz.
 * Uygulama modülleri DB_PATH ayarlandıktan sonra yüklenir.
 */
export async function startTestServer({ env = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sakin-test-"));
  process.env.DB_PATH = join(dir, "test.db");
  process.env.SESSION_SECRET = "test-anahtari";
  Object.assign(process.env, env); // ör. canlı mod: SEED_DEMO, PUBLIC_MODE, INVITE_CODE

  const { db } = await import("../src/db/connection.js");
  const { resetDatabase } = await import("../src/db/setup.js");
  const { app } = await import("../src/app.js");

  await resetDatabase(db);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }

  return { baseUrl, db, close, client: (headers) => createClient(baseUrl, headers) };
}

/** Çerezi hatırlayan basit istemci: her çağrı ayrı bir "tarayıcı" gibidir. extraHeaders her isteğe eklenir. */
export function createClient(baseUrl, extraHeaders = {}) {
  let cookie = "";

  async function request(method, path, body) {
    const headers = { ...extraHeaders };
    if (cookie) headers.cookie = cookie;
    let payload;
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = typeof body === "string" ? body : JSON.stringify(body);
    }
    const res = await fetch(baseUrl + path, { method, headers, body: payload });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = null; }
    return { status: res.status, body: json, text, headers: res.headers };
  }

  return {
    get: (path) => request("GET", path),
    post: (path, body) => request("POST", path, body ?? {}),
    patch: (path, body) => request("PATCH", path, body),
    put: (path, body) => request("PUT", path, body),
    del: (path) => request("DELETE", path),
    raw: request,
    get cookie() { return cookie; },
  };
}

export const DEMO = { email: "deniz@ornek.com", password: "sakin1234" };
