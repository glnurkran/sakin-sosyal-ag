import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
let deniz;
before(async () => {
  ctx = await startTestServer();
  deniz = ctx.client();
  await deniz.post("/api/auth/login", DEMO);
});
after(async () => { await ctx.close(); });

test("oturumsuz kaydetme ve liste 401", async () => {
  const c = ctx.client();
  assert.equal((await c.put("/api/posts/3/save")).status, 401);
  assert.equal((await c.get("/api/saved")).status, 401);
});

test("kaydet → is_saved true, listede görünür; tekrar kaydetmek bir şey değiştirmez", async () => {
  assert.equal((await deniz.get("/api/posts/23")).body.data.is_saved, false);
  const res = await deniz.put("/api/posts/23/save");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, { is_saved: true });
  assert.equal((await deniz.put("/api/posts/23/save")).status, 200);
  assert.equal((await deniz.get("/api/posts/23")).body.data.is_saved, true);

  const list = (await deniz.get("/api/saved")).body.data;
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].id, 23);
  assert.equal(list.items[0].is_saved, true);
  assert.equal(list.has_more, false);
});

test("kaydedilenler kişiye özel; başkası benim kaydımı görmez", async () => {
  const ayse = ctx.client();
  await ayse.post("/api/auth/login", { email: "ayse@ornek.com", password: DEMO.password });
  assert.equal((await ayse.get("/api/posts/23")).body.data.is_saved, false);
  assert.deepEqual((await ayse.get("/api/saved")).body.data.items, []);
});

test("son kaydedilen en üstte; çıkarınca listeden düşer", async () => {
  await deniz.put("/api/posts/9/save");
  // Kaydetme zamanını kesinleştir: 23 eskiden, 9 şimdi
  ctx.db.prepare("UPDATE saved_posts SET created_at = '2020-01-01T00:00:00Z' WHERE post_id = 23").run();
  assert.deepEqual((await deniz.get("/api/saved")).body.data.items.map((p) => p.id), [9, 23]);

  assert.equal((await deniz.del("/api/posts/9/save")).status, 204);
  assert.equal((await deniz.del("/api/posts/9/save")).status, 204);
  assert.deepEqual((await deniz.get("/api/saved")).body.data.items.map((p) => p.id), [23]);
});

test("olmayan gönderi 404; gönderi silinince kayıt da silinir", async () => {
  assert.equal((await deniz.put("/api/posts/9999/save")).status, 404);
  const mert = ctx.client();
  await mert.post("/api/auth/login", { email: "mert@ornek.com", password: DEMO.password });
  await deniz.put("/api/posts/10/save");
  assert.equal((await mert.del("/api/posts/10")).status, 204);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM saved_posts WHERE post_id = 10").get().c, 0);
});
