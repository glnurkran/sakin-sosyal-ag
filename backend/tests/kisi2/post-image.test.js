import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "../helpers.js";

let ctx;
let writer;
before(async () => {
  ctx = await startTestServer();
  writer = ctx.client();
  const res = await writer.post("/api/auth/register", {
    name: "Foto Yazar", username: "fotoyazar", email: "foto@ornek.com", password: "Gizli1234", hobby_ids: [1, 3],
  });
  assert.equal(res.status, 201);
});
after(async () => { await ctx.close(); });

const STORED = /^\/uploads\/[a-f0-9]{32}\.jpg$/;
const IMAGE = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U";

test("fotoğraflı gönderi: image_url saklanır ve döner", async () => {
  const res = await writer.post("/api/posts", { hobby_id: 1, content: "Kitabın kapağı", image_url: IMAGE });
  assert.equal(res.status, 201);
  assert.match(res.body.data.image_url, STORED);
  assert.equal((await writer.get(`/api/posts/${res.body.data.id}`)).body.data.image_url, res.body.data.image_url);
});

test("fotoğrafsız gönderide image_url null", async () => {
  const res = await writer.post("/api/posts", { hobby_id: 3, content: "Bugün yürüdüm" });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.image_url, null);
});

test("düzenlemede fotoğraf eklenir, değişir ve null ile kaldırılır", async () => {
  const [post] = (await writer.get("/api/users/fotoyazar/posts")).body.data.items;
  const added = await writer.patch(`/api/posts/${post.id}`, { image_url: IMAGE });
  assert.equal(added.status, 200);
  assert.match(added.body.data.image_url, STORED);
  assert.equal(added.body.data.is_edited, true);
  const removed = await writer.patch(`/api/posts/${post.id}`, { image_url: null });
  assert.equal(removed.body.data.image_url, null);
  assert.equal(removed.body.data.content, post.content);
});

test("geçersiz ya da çok büyük fotoğraf VALIDATION; gönderi oluşmaz", async () => {
  const bad = await writer.post("/api/posts", { hobby_id: 1, content: "x", image_url: "javascript:alert(1)" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.fields.image_url, "Bu fotoğraf kaydedilemedi. Başka bir görsel seçebilirsin.");
  const svg = await writer.post("/api/posts", { hobby_id: 1, content: "x", image_url: "data:image/svg+xml;base64,PHN2Zz4=" });
  assert.equal(svg.status, 400);
  const big = await writer.post("/api/posts", { hobby_id: 1, content: "x", image_url: `data:image/jpeg;base64,${"A".repeat(700001)}` });
  assert.equal(big.status, 400);
  assert.equal(big.body.error.fields.image_url, "Fotoğraf çok büyük. Daha küçük bir görsel seçebilirsin.");
});
