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

test("gönderi: hiçbir şey değişmeden kaydedince 'düzenlendi' olmaz, değişince olur", async () => {
  const before = (await deniz.get("/api/posts/1")).body.data;
  assert.equal(before.is_edited, false);

  const same = await deniz.patch("/api/posts/1", { content: `  ${before.content} `, hobby_id: before.hobby.id, image_url: null });
  assert.equal(same.status, 200);
  assert.deepEqual(same.body.data, before);
  assert.equal(ctx.db.prepare("SELECT updated_at FROM posts WHERE id = 1").get().updated_at, null);

  // Yalnızca hobinin değişmesi de düzenlemedir
  const changed = await deniz.patch("/api/posts/1", { content: before.content, hobby_id: 2, image_url: null });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.data.is_edited, true);
  assert.equal(changed.body.data.hobby.id, 2);
});

test("yorum: aynı metinle kaydedince 'düzenlendi' olmaz, değişince olur", async () => {
  const created = (await deniz.post("/api/posts/1/comments", { content: "İlk hâli" })).body.data;
  const same = await deniz.patch(`/api/comments/${created.id}`, { content: " İlk hâli " });
  assert.equal(same.status, 200);
  assert.equal(same.body.data.is_edited, false);
  const changed = await deniz.patch(`/api/comments/${created.id}`, { content: "Yeni hâli" });
  assert.equal(changed.body.data.is_edited, true);
});
