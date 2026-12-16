import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx.close(); });

test("demo verisi: 4 hobi, 6 kullanıcı, 5 arkadaşlık kaydı", () => {
  const count = (table) => ctx.db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c;
  assert.equal(count("hobbies"), 4);
  assert.equal(count("users"), 6);
  assert.equal(count("friendships"), 5);
  assert.deepEqual(
    ctx.db.prepare("SELECT slug FROM hobbies ORDER BY id").all().map((r) => r.slug),
    ["kitap", "muzik", "spor", "film-dizi"],
  );
});

test("demo şifresi düz metin değil, bcrypt ile doğrulanıyor", () => {
  const user = ctx.db.prepare("SELECT password_hash FROM users WHERE email = ?").get(DEMO.email);
  assert.notEqual(user.password_hash, DEMO.password);
  assert.ok(bcrypt.compareSync(DEMO.password, user.password_hash));
});

test("yabancı anahtarlar açık", () => {
  assert.equal(ctx.db.pragma("foreign_keys", { simple: true }), 1);
});

test("bilinmeyen /api adresi 404 NOT_FOUND döner", async () => {
  const res = await ctx.client().get("/api/olmayan-adres");
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, "NOT_FOUND");
  assert.equal(typeof res.body.error.message, "string");
});

test("bozuk JSON gövdesi 400 VALIDATION döner", async () => {
  const res = await ctx.client().raw("POST", "/api/auth/login", "{bozuk");
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "VALIDATION");
});

test("ön yüz aynı sunucudan dağıtılıyor", async () => {
  const res = await ctx.client().get("/");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /text\/html/);
  assert.match(res.text, /<html/i);
});

test("oturum gerektiren adres oturumsuz 401 UNAUTHORIZED döner", async () => {
  const res = await ctx.client().get("/api/auth/me");
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, "UNAUTHORIZED");
});
