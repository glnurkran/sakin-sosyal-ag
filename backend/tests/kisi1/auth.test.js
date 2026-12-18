import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx.close(); });

const newUser = (over = {}) => ({
  name: "Deneme Kişi",
  username: "deneme",
  email: "deneme@ornek.com",
  password: "Gizli1234",
  hobby_ids: [1, 3],
  ...over,
});

function assertMe(me, expected) {
  assert.deepEqual(Object.keys(me).sort(), ["bio", "cover", "email", "hobbies", "id", "name", "photo_url", "username"]);
  for (const [key, value] of Object.entries(expected)) assert.deepEqual(me[key], value);
  assert.equal("password_hash" in me, false);
}

test("GET /api/hobbies oturumsuz 4 hobiyi döner", async () => {
  const res = await ctx.client().get("/api/hobbies");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, [
    { id: 1, name: "Kitap", slug: "kitap" },
    { id: 2, name: "Müzik", slug: "muzik" },
    { id: 3, name: "Spor", slug: "spor" },
    { id: 4, name: "Film/Dizi", slug: "film-dizi" },
  ]);
});

test("giriş: demo hesabı Me döner ve oturum açılır", async () => {
  const c = ctx.client();
  const res = await c.post("/api/auth/login", DEMO);
  assert.equal(res.status, 200);
  assertMe(res.body.data, {
    id: 1, username: "deniz", email: DEMO.email, photo_url: null,
    hobbies: [
      { id: 1, name: "Kitap", slug: "kitap" },
      { id: 2, name: "Müzik", slug: "muzik" },
      { id: 4, name: "Film/Dizi", slug: "film-dizi" },
    ],
  });
  assert.ok(c.cookie.startsWith("sakin.sid="));

  const me = await c.get("/api/auth/me");
  assert.equal(me.status, 200);
  assert.equal(me.body.data.username, "deniz");
});

test("giriş: e-posta büyük harfle ve boşluklu yazılsa da çalışır", async () => {
  const res = await ctx.client().post("/api/auth/login", { email: "  Deniz@Ornek.com ", password: DEMO.password });
  assert.equal(res.status, 200);
});

test("giriş: yanlış şifre ve olmayan hesap aynı hatayı verir", async () => {
  const wrong = await ctx.client().post("/api/auth/login", { email: DEMO.email, password: "yanlis1234" });
  const missing = await ctx.client().post("/api/auth/login", { email: "yok@ornek.com", password: "yanlis1234" });
  for (const res of [wrong, missing]) {
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, "INVALID_CREDENTIALS");
  }
  assert.equal(wrong.body.error.message, missing.body.error.message);
});

test("giriş: boş alanlar VALIDATION", async () => {
  const res = await ctx.client().post("/api/auth/login", {});
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "VALIDATION");
});

test("çıkış: 204 ve oturum kapanır; oturumsuz çıkış da 204", async () => {
  const c = ctx.client();
  await c.post("/api/auth/login", DEMO);
  const out = await c.post("/api/auth/logout");
  assert.equal(out.status, 204);
  assert.equal(out.text, "");
  const me = await c.get("/api/auth/me");
  assert.equal(me.status, 401);

  const again = await ctx.client().post("/api/auth/logout");
  assert.equal(again.status, 204);
});

test("kayıt: 201 Me, oturum açılır, şifre özetlenir, ad/e-posta düzenlenir", async () => {
  const c = ctx.client();
  const res = await c.post("/api/auth/register", newUser({ name: "  Deneme Kişi  ", username: "Deneme", email: "DENEME@ornek.com" }));
  assert.equal(res.status, 201);
  assertMe(res.body.data, {
    name: "Deneme Kişi", username: "deneme", email: "deneme@ornek.com", bio: "", photo_url: null,
    hobbies: [{ id: 1, name: "Kitap", slug: "kitap" }, { id: 3, name: "Spor", slug: "spor" }],
  });
  const me = await c.get("/api/auth/me");
  assert.equal(me.body.data.id, res.body.data.id);

  const row = ctx.db.prepare("SELECT password_hash, created_at FROM users WHERE username = 'deneme'").get();
  assert.notEqual(row.password_hash, "Gizli1234");
  assert.match(row.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

  const login = await ctx.client().post("/api/auth/login", { email: "deneme@ornek.com", password: "Gizli1234" });
  assert.equal(login.status, 200);
});

test("kayıt: aynı e-posta EMAIL_TAKEN, aynı kullanıcı adı USERNAME_TAKEN", async () => {
  const email = await ctx.client().post("/api/auth/register", newUser({ username: "baskasi", email: DEMO.email }));
  assert.equal(email.status, 409);
  assert.equal(email.body.error.code, "EMAIL_TAKEN");

  const username = await ctx.client().post("/api/auth/register", newUser({ username: "deniz", email: "yeni@ornek.com" }));
  assert.equal(username.status, 409);
  assert.equal(username.body.error.code, "USERNAME_TAKEN");
});

test("kayıt: geçersiz alanlar VALIDATION ve her alan için mesaj", async () => {
  const res = await ctx.client().post("/api/auth/register", {
    name: "", username: "a b", email: "eposta-degil", password: "kisa", hobby_ids: [],
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "VALIDATION");
  assert.deepEqual(Object.keys(res.body.error.fields).sort(), ["email", "hobby_ids", "name", "password", "username"]);
  assert.equal(res.body.error.message, res.body.error.fields.name);
});

test("kayıt: şifre ve alan kuralları sunucuda da uygulanır", async () => {
  const res = await ctx.client().post("/api/auth/register", newUser({ name: "Ali123", username: "1ali", email: "ali@posta", password: "Qwerty123" }));
  assert.equal(res.status, 400);
  assert.deepEqual(res.body.error.fields, {
    name: "Adında yalnızca harf, boşluk ve . ' - kullanabilirsin.",
    username: "Kullanıcı adı bir harfle başlamalı.",
    email: "Geçerli bir e-posta adresi yazmalısın.",
    password: "Bu şifre çok yaygın, kolay tahmin edilir. Başka bir şifre seçebilirsin.",
  });
});

test("kayıt: hobi kuralları (en az 1, üst sınır yok, tekrar yok, var olan hobi)", async () => {
  const cases = [
    [[], "En az 1 hobi seçmelisin."],
    [[1, 1], "Aynı hobiyi iki kez seçemezsin."],
    [[9], "Geçersiz bir hobi seçildi."],
    ["1", "Hobilerini seçmelisin."],
  ];
  for (const [hobby_ids, message] of cases) {
    const res = await ctx.client().post("/api/auth/register", newUser({ username: "hobitest", email: "hobi@ornek.com", hobby_ids }));
    assert.equal(res.status, 400, JSON.stringify(hobby_ids));
    assert.equal(res.body.error.fields.hobby_ids, message);
  }
  const all = await ctx.client().post("/api/auth/register", newUser({ username: "hobitest", email: "hobi@ornek.com", hobby_ids: [1, 2, 3, 4] }));
  assert.equal(all.status, 201);
  assert.equal(all.body.data.hobbies.length, 4);
});

test("geliştirme ortamı: davet kodu gerekmez, demo verisi açık", async () => {
  const res = await ctx.client().get("/api/auth/options");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, { invite_required: false, demo: true });
});

test("güvenlik başlıkları her yanıtta var; geliştirmede geliştirme dosyaları açık", async () => {
  const res = await ctx.client().get("/");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.equal((await ctx.client().get("/js/mock-server.js")).status, 200);
});
