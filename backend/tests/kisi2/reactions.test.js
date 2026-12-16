import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx.close(); });

async function as(email) {
  const c = ctx.client();
  await c.post("/api/auth/login", { email, password: DEMO.password });
  return c;
}

test("oturumsuz tepki 401", async () => {
  assert.equal((await ctx.client().put("/api/posts/3/reaction", { type: "onerdim" })).status, 401);
});

test("tepki ver, değiştir, geri al; arkadaşlık gerekmez", async () => {
  const deniz = await as(DEMO.email);
  // Elif arkadaş değil (post 23)
  const given = await deniz.put("/api/posts/23/reaction", { type: "onerdim" });
  assert.equal(given.status, 200);
  assert.deepEqual(given.body.data, { my_reaction: "onerdim" });
  assert.equal((await deniz.get("/api/posts/23")).body.data.my_reaction, "onerdim");

  const changed = await deniz.put("/api/posts/23/reaction", { type: "denemek_istiyorum" });
  assert.deepEqual(changed.body.data, { my_reaction: "denemek_istiyorum" });
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM reactions WHERE post_id = 23 AND user_id = 1").get().c, 1);

  const removed = await deniz.del("/api/posts/23/reaction");
  assert.equal(removed.status, 204);
  assert.equal((await deniz.get("/api/posts/23")).body.data.my_reaction, null);
  // Tepki yokken geri almak da 204
  assert.equal((await deniz.del("/api/posts/23/reaction")).status, 204);
});

test("geçersiz tür VALIDATION, olmayan gönderi 404", async () => {
  const deniz = await as(DEMO.email);
  const bad = await deniz.put("/api/posts/3/reaction", { type: "begendim" });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.error.code, "VALIDATION");
  assert.equal((await deniz.put("/api/posts/9999/reaction", { type: "onerdim" })).status, 404);
  assert.equal((await deniz.del("/api/posts/9999/reaction")).status, 404);
});

test("kendi gönderisine tepki verilebilir; sayılar yalnızca sahibine", async () => {
  const deniz = await as(DEMO.email);
  await deniz.put("/api/posts/1/reaction", { type: "onerdim" });
  const mine = (await deniz.get("/api/posts/1")).body.data;
  assert.equal(mine.my_reaction, "onerdim");
  assert.equal(mine.reaction_counts.onerdim, 1);

  const ayse = await as("ayse@ornek.com");
  const theirs = (await ayse.get("/api/posts/1")).body.data;
  assert.equal(theirs.reaction_counts, null);
  assert.equal(theirs.my_reaction, "denemek_istiyorum");
});

test("kimin tepki verdiği: yalnızca sahibi görür, yeniden eskiye", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/posts/2/reactions");
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 4);
  for (const entry of res.body.data) {
    assert.deepEqual(Object.keys(entry).sort(), ["created_at", "type", "user"]);
    assert.deepEqual(Object.keys(entry.user).sort(), ["id", "name", "photo_url", "username"]);
  }
  assert.deepEqual(res.body.data.map((e) => e.user.username).sort(), ["ayse", "elif", "mert", "zeynep"]);

  const ayse = await as("ayse@ornek.com");
  const forbidden = await ayse.get("/api/posts/2/reactions");
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.error.code, "FORBIDDEN");
  assert.equal((await deniz.get("/api/posts/9999/reactions")).status, 404);
});
