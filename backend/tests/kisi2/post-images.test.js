import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { startTestServer } from "../helpers.js";

let ctx;
let writer;
let other;
let uploads;
before(async () => {
  ctx = await startTestServer();
  ({ UPLOADS_DIR: uploads } = await import("../../src/services/images.service.js"));
  writer = ctx.client();
  assert.equal((await writer.post("/api/auth/register", {
    name: "Çok Foto", username: "cokfoto", email: "cok@ornek.com", password: "Gizli1234", hobby_ids: [1, 3],
  })).status, 201);
  other = ctx.client();
  assert.equal((await other.post("/api/auth/register", {
    name: "Başka", username: "baskafoto", email: "baska@ornek.com", password: "Gizli1234", hobby_ids: [1],
  })).status, 201);
});
after(async () => { await ctx.close(); });

// Her biri ayrı bir dosya olsun diye baytları farklı, imzası geçerli JPEG
const jpeg = (n) => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, n]), Buffer.alloc(40, n)]).toString("base64")}`;
const STORED = /^\/uploads\/[a-f0-9]{32}\.jpg$/;
const fileOf = (url) => join(uploads, url.slice("/uploads/".length));
const reset = () => ctx.db.prepare("DELETE FROM posts WHERE user_id IN (SELECT id FROM users WHERE username = 'cokfoto')").run();

test("dört fotoğraf sırasıyla saklanır; image_url ilkidir", async () => {
  reset();
  const res = await writer.post("/api/posts", { hobby_id: 1, content: "Kitaplığım", images: [jpeg(1), jpeg(2), jpeg(3), jpeg(4)] });
  assert.equal(res.status, 201);
  const { images, image_url: first } = res.body.data;
  assert.equal(images.length, 4);
  assert.ok(images.every((url) => STORED.test(url) && existsSync(fileOf(url))));
  assert.equal(new Set(images).size, 4);
  assert.equal(first, images[0]);
  assert.deepEqual((await writer.get(`/api/posts/${res.body.data.id}`)).body.data.images, images);
});

test("beşinci fotoğraf ve hatalı fotoğraf reddedilir; hiçbir dosya yazılmaz", async () => {
  reset();
  const files = () => ctx.db.prepare("SELECT COUNT(*) c FROM post_images").get().c;
  const before = files();
  const five = await writer.post("/api/posts", { hobby_id: 1, content: "x", images: [1, 2, 3, 4, 5].map(jpeg) });
  assert.equal(five.status, 400);
  assert.match(five.body.error.fields.images, /en fazla 4/);
  const bad = await writer.post("/api/posts", { hobby_id: 1, content: "x", images: [jpeg(1), "data:image/jpeg;base64,PHN2Zz4="] });
  assert.equal(bad.status, 400);
  assert.equal(files(), before);
  assert.equal((await writer.post("/api/posts", { hobby_id: 1, content: "x", images: "tek" })).status, 400);
});

test("düzenleme: biri çıkarılır, yenisi eklenir, sıra korunur; çıkanın dosyası silinir", async () => {
  reset();
  const post = (await writer.post("/api/posts", { hobby_id: 1, content: "Üç foto", images: [jpeg(1), jpeg(2), jpeg(3)] })).body.data;
  const [a, b, c] = post.images;
  const res = await writer.patch(`/api/posts/${post.id}`, { images: [c, a, jpeg(9)] });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.is_edited, true);
  assert.deepEqual(res.body.data.images.slice(0, 2), [c, a]);
  assert.match(res.body.data.images[2], STORED);
  assert.equal(existsSync(fileOf(b)), false);
  assert.ok(existsSync(fileOf(a)) && existsSync(fileOf(c)));

  // Aynı liste yeniden gönderilirse değişiklik sayılmaz
  ctx.db.prepare("UPDATE posts SET is_edited = 0 WHERE id = ?").run(post.id);
  const same = await writer.patch(`/api/posts/${post.id}`, { images: res.body.data.images });
  assert.equal(same.body.data.is_edited, false);

  // Hepsini kaldırmak
  const none = await writer.patch(`/api/posts/${post.id}`, { images: [] });
  assert.deepEqual(none.body.data.images, []);
  assert.equal(none.body.data.image_url, null);
  assert.ok(res.body.data.images.every((url) => !existsSync(fileOf(url))));
});

test("başka bir gönderinin fotoğraf yolu kullanılamaz; silinen gönderinin dosyaları gider", async () => {
  reset();
  const mine = (await writer.post("/api/posts", { hobby_id: 1, content: "Benim", images: [jpeg(5), jpeg(6)] })).body.data;
  const theirs = (await other.post("/api/posts", { hobby_id: 1, content: "Onun" })).body.data;
  const steal = await other.patch(`/api/posts/${theirs.id}`, { images: [mine.images[0]] });
  assert.equal(steal.status, 400);
  assert.equal((await writer.del(`/api/posts/${mine.id}`)).status, 204);
  assert.ok(mine.images.every((url) => !existsSync(fileOf(url))));
});

test("eski istemci: tek image_url hâlâ çalışır", async () => {
  reset();
  const post = (await writer.post("/api/posts", { hobby_id: 3, content: "Eski", image_url: jpeg(7) })).body.data;
  assert.equal(post.images.length, 1);
  const removed = await writer.patch(`/api/posts/${post.id}`, { image_url: null });
  assert.deepEqual(removed.body.data.images, []);
});
