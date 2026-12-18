import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "../helpers.js";

// Canlı test ortamı: demo verisi yok, herkese açık mod, davet kodlu kayıt
let ctx;
before(async () => {
  ctx = await startTestServer({
    env: { SEED_DEMO: "false", PUBLIC_MODE: "true", INVITE_CODE: "SAKIN-TEST42" },
  });
});
after(async () => { await ctx.close(); });

let ipCounter = 0;
// Her test farklı bir istemci IP'siyle gelsin (deneme sınırları IP başına)
const fromNewIp = () => ctx.client({ "x-forwarded-for": `10.0.0.${++ipCounter}` });

const newUser = (over = {}) => ({
  name: "Gerçek Kişi",
  username: `gercek${ipCounter}`,
  email: `gercek${ipCounter}@ornek.com`,
  password: "Gizli1234",
  hobby_ids: [1],
  ...over,
});

test("veritabanı demo kişileri olmadan kurulur; hobiler vardır", () => {
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM users").get().c, 0);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM posts").get().c, 0);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM hobbies").get().c, 4);
});

test("giriş ekranı seçenekleri: davet kodu gerekir, demo yok", async () => {
  const res = await fromNewIp().get("/api/auth/options");
  assert.deepEqual(res.body.data, { invite_required: true, demo: false });
});

test("demo hesabıyla girilemez", async () => {
  const res = await fromNewIp().post("/api/auth/login", { email: "deniz@ornek.com", password: "sakin1234" });
  assert.equal(res.status, 401);
  assert.equal(res.body.error.code, "INVALID_CREDENTIALS");
});

test("davet kodu: yoksa ya da yanlışsa VALIDATION, doğruysa (harf büyüklüğü önemsiz) kayıt olur", async () => {
  const c = fromNewIp();
  const missing = await c.post("/api/auth/register", newUser());
  assert.equal(missing.status, 400);
  assert.equal(missing.body.error.fields.invite_code, "Davet kodu hatalı. Kodu seni davet eden kişiden alabilirsin.");

  const wrong = await c.post("/api/auth/register", newUser({ invite_code: "SAKIN-YANLIS" }));
  assert.equal(wrong.status, 400);
  assert.ok(wrong.body.error.fields.invite_code);

  const ok = await c.post("/api/auth/register", newUser({ invite_code: "  sakin-test42 " }));
  assert.equal(ok.status, 201);
  assert.equal((await c.get("/api/auth/me")).status, 200);
});

test("geliştirme dosyaları dağıtılmaz; uygulama dosyaları dağıtılır", async () => {
  const c = fromNewIp();
  for (const path of ["/js/mock-server.js", "/js/mock-data.js", "/stil-rehberi.html"]) {
    assert.equal((await c.get(path)).status, 404, path);
  }
  assert.equal((await c.get("/js/api.js")).status, 200);
  assert.equal((await c.get("/")).status, 200);
});

test("sayfalar sürümlü dosya adresi verir; sürümlü dosyalar saklanır, geliştirme dosyaları orada da kapalı", async () => {
  const c = fromNewIp();
  const page = await fetch(`${ctx.baseUrl}/akis.html`);
  assert.equal(page.headers.get("cache-control"), "no-cache");
  const html = await page.text();
  const [, version] = /src="\/v\/([0-9a-f]{12})\/js\/sayfalar\/akis\.js"/.exec(html);
  assert.ok(html.includes(`<link rel="modulepreload" href="/v/${version}/js/ortak/dom.js">`));
  assert.ok(!html.includes("mock-server"), "yalnızca sahte modda gereken dosya önceden istenmez");
  assert.ok(!/(href|src)="(css|js|img)\//.test(html));

  // Sayfada adı geçen her dosya gerçekten var ve saklanabiliyor
  for (const [, path] of html.matchAll(/(?:href|src)="(\/v\/[^"]+)"/g)) {
    const res = await fetch(ctx.baseUrl + path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get("cache-control"), /max-age=31536000, immutable/, path);
    assert.equal(res.headers.get("set-cookie"), null);
    await res.arrayBuffer();
  }
  const old = await fetch(`${ctx.baseUrl}/v/000000000000/js/api.js`);
  assert.equal(old.headers.get("cache-control"), "no-cache", "eski sürüm adresi güncel dosyayı saklatmaz");
  await old.arrayBuffer();
  for (const path of ["js/mock-server.js", "js/mock-data.js", "akis.html", "stil-rehberi.html"]) {
    assert.equal((await c.get(`/v/${version}/${path}`)).status, 404, path);
  }
  assert.equal((await c.get("/olmayan.html")).status, 404);
});

test("içerik güvenlik politikası gönderilir", async () => {
  const csp = (await fromNewIp().get("/")).headers.get("content-security-policy");
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
});

test("HTTPS (tünel) arkasında oturum çerezi Secure olur", async () => {
  const c = ctx.client({ "x-forwarded-for": "10.0.1.1", "x-forwarded-proto": "https" });
  const res = await c.post("/api/auth/register", newUser({ username: "httpskisi", email: "https@ornek.com", invite_code: "SAKIN-TEST42" }));
  assert.equal(res.status, 201);
  assert.match(res.headers.get("set-cookie"), /;\s*Secure/i);
  assert.match(res.headers.get("set-cookie"), /HttpOnly/i);
});

test("10 hatalı girişten sonra aynı IP'den giriş 429 TOO_MANY_REQUESTS; başka IP etkilenmez", async () => {
  const attacker = fromNewIp();
  for (let i = 0; i < 10; i += 1) {
    const res = await attacker.post("/api/auth/login", { email: "https@ornek.com", password: "yanlis-sifre" });
    assert.equal(res.status, 401);
  }
  const blocked = await attacker.post("/api/auth/login", { email: "https@ornek.com", password: "Gizli1234" });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error.code, "TOO_MANY_REQUESTS");
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);

  const friend = fromNewIp();
  assert.equal((await friend.post("/api/auth/login", { email: "https@ornek.com", password: "Gizli1234" })).status, 200);
});

test("başarılı giriş hatalı deneme sayacını sıfırlar", async () => {
  const c = fromNewIp();
  for (let i = 0; i < 9; i += 1) await c.post("/api/auth/login", { email: "https@ornek.com", password: "yanlis-sifre" });
  assert.equal((await c.post("/api/auth/login", { email: "https@ornek.com", password: "Gizli1234" })).status, 200);
  for (let i = 0; i < 9; i += 1) await c.post("/api/auth/login", { email: "https@ornek.com", password: "yanlis-sifre" });
  assert.equal((await c.post("/api/auth/login", { email: "https@ornek.com", password: "Gizli1234" })).status, 200);
});

test("bir IP'den saatte en fazla 10 kayıt denemesi", async () => {
  const c = fromNewIp();
  for (let i = 0; i < 10; i += 1) await c.post("/api/auth/register", { name: "" });
  const res = await c.post("/api/auth/register", { name: "" });
  assert.equal(res.status, 429);
  assert.equal(res.body.error.code, "TOO_MANY_REQUESTS");
});
