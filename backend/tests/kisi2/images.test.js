import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
let images;
before(async () => {
  ctx = await startTestServer();
  images = await import("../../src/services/images.service.js");
});
after(async () => { await ctx.close(); });

// Gerçek dosya imzalarıyla küçük örnekler
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
const dataUrl = (type, bytes) => `data:image/${type};base64,${bytes.toString("base64")}`;
const STORED = /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/;
const fileOf = (url) => join(images.UPLOADS_DIR, url.slice("/uploads/".length));

async function as(email) {
  const c = ctx.client();
  await c.post("/api/auth/login", { email, password: DEMO.password });
  return c;
}

test("profil fotoğrafı dosyaya yazılır; yanıtta yalnızca yol döner; dosya önbelleklenebilir sunulur", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.patch("/api/users/me", { photo_url: dataUrl("jpeg", JPEG) });
  assert.equal(res.status, 200);
  const url = res.body.data.photo_url;
  assert.match(url, STORED);
  assert.ok(url.endsWith(".jpg"));
  assert.deepEqual(readFileSync(fileOf(url)), JPEG);

  const file = await fetch(ctx.baseUrl + url);
  assert.equal(file.status, 200);
  assert.match(file.headers.get("content-type"), /image\/jpeg/);
  assert.match(file.headers.get("cache-control"), /immutable/);
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), JPEG);

  // Profil ve gönderi kartlarında da yalnızca yol görünür
  assert.equal((await deniz.get("/api/users/deniz")).body.data.photo_url, url);
});

test("değişmeyen fotoğrafı geri göndermek bir şey değiştirmez; yenisi eskisini siler", async () => {
  const deniz = await as(DEMO.email);
  const first = (await deniz.get("/api/auth/me")).body.data.photo_url;
  const same = await deniz.patch("/api/users/me", { photo_url: first, bio: "Yeni bio" });
  assert.equal(same.status, 200);
  assert.equal(same.body.data.photo_url, first);
  assert.ok(existsSync(fileOf(first)));

  const replaced = await deniz.patch("/api/users/me", { photo_url: dataUrl("png", PNG) });
  assert.match(replaced.body.data.photo_url, /\.png$/);
  assert.equal(existsSync(fileOf(first)), false);
  assert.equal((await fetch(ctx.baseUrl + first)).status, 404);

  const removed = await deniz.patch("/api/users/me", { photo_url: null });
  assert.equal(removed.body.data.photo_url, null);
  assert.equal(existsSync(fileOf(replaced.body.data.photo_url)), false);
});

test("başkasının fotoğraf yoluna bağlanılamaz; imzası tutmayan görsel reddedilir", async () => {
  const ayse = await as("ayse@ornek.com");
  const mine = (await ayse.patch("/api/users/me", { photo_url: dataUrl("jpeg", JPEG) })).body.data.photo_url;

  const mert = await as("mert@ornek.com");
  const steal = await mert.patch("/api/users/me", { photo_url: mine });
  assert.equal(steal.status, 400);
  assert.ok(steal.body.error.fields.photo_url);

  // PNG diye gönderilen düz metin
  const fake = await mert.patch("/api/users/me", { photo_url: dataUrl("png", Buffer.from("<html>merhaba</html>")) });
  assert.equal(fake.status, 400);
  assert.equal(fake.body.error.fields.photo_url, "Bu fotoğraf okunamadı. Başka bir görsel seçebilirsin.");
  assert.ok(existsSync(fileOf(mine)));
});

test("gönderi fotoğrafı: akışta yol döner, düzenlemede değişmeyen yol korunur, silinince dosya gider", async () => {
  const c = ctx.client();
  await c.post("/api/auth/register", {
    name: "Foto Kişi", username: "fotokisi", email: "fotokisi@ornek.com", password: "Gizli1234", hobby_ids: [1],
  });
  const post = (await c.post("/api/posts", { hobby_id: 1, content: "Kapak", image_url: dataUrl("jpeg", JPEG) })).body.data;
  assert.match(post.image_url, STORED);

  const feed = (await c.get("/api/feed/hobby/kitap")).body.data.items;
  assert.equal(feed.find((p) => p.id === post.id).image_url, post.image_url);

  const edited = await c.patch(`/api/posts/${post.id}`, { content: "Kapak, ikinci gün", image_url: post.image_url });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.image_url, post.image_url);
  assert.ok(existsSync(fileOf(post.image_url)));

  assert.equal((await c.del(`/api/posts/${post.id}`)).status, 204);
  assert.equal(existsSync(fileOf(post.image_url)), false);
});

test("olmayan yüklenmiş dosya 404 döner", async () => {
  const res = await fetch(`${ctx.baseUrl}/uploads/${"0".repeat(32)}.jpg`);
  assert.equal(res.status, 404);
});

test("eski sürümden kalan veritabanına gömülü fotoğraflar dosyaya taşınır", () => {
  ctx.db.prepare("UPDATE users SET photo_url = ? WHERE id = 6").run(dataUrl("jpeg", JPEG));
  ctx.db.prepare("UPDATE posts SET image_url = ? WHERE id = 23").run(dataUrl("png", PNG));
  ctx.db.prepare("UPDATE posts SET image_url = ? WHERE id = 24").run(dataUrl("png", Buffer.from("bozuk")));

  assert.equal(images.moveInlineImages(ctx.db), 3);
  const photo = ctx.db.prepare("SELECT photo_url FROM users WHERE id = 6").get().photo_url;
  const image = ctx.db.prepare("SELECT image_url FROM posts WHERE id = 23").get().image_url;
  assert.match(photo, STORED);
  assert.match(image, /\.png$/);
  assert.deepEqual(readFileSync(fileOf(image)), PNG);
  // İmzası tutmayan eski değer okunamaz; kırık görsel çıkmasın diye boşaltılır
  assert.equal(ctx.db.prepare("SELECT image_url FROM posts WHERE id = 24").get().image_url, null);
  assert.equal(images.moveInlineImages(ctx.db), 0);
});
