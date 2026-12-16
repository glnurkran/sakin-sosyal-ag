import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
let elif;
before(async () => {
  ctx = await startTestServer();
  elif = ctx.client();
  await elif.post("/api/auth/login", { email: "elif@ornek.com", password: DEMO.password });
});
after(async () => { await ctx.close(); });

test("oturumsuz şikayet 401", async () => {
  assert.equal((await ctx.client().post("/api/reports", { post_id: 1 })).status, 401);
});

test("gönderi şikayeti kaydedilir; içerik gizlenmez", async () => {
  const res = await elif.post("/api/reports", { post_id: 3, reason: "  Konu dışı  " });
  assert.equal(res.status, 201);
  assert.ok(Number.isInteger(res.body.data.id));
  const row = ctx.db.prepare("SELECT * FROM reports WHERE id = ?").get(res.body.data.id);
  assert.equal(row.reporter_id, 6);
  assert.equal(row.post_id, 3);
  assert.equal(row.comment_id, null);
  assert.equal(row.reason, "Konu dışı");
  assert.equal((await elif.get("/api/posts/3")).status, 200);
});

test("yorum şikayeti; neden isteğe bağlı", async () => {
  const res = await elif.post("/api/reports", { comment_id: 2 });
  assert.equal(res.status, 201);
  assert.equal(ctx.db.prepare("SELECT reason FROM reports WHERE id = ?").get(res.body.data.id).reason, "");
});

test("ikisi birden ya da hiçbiri VALIDATION; olmayan kayıt 404", async () => {
  assert.equal((await elif.post("/api/reports", {})).status, 400);
  assert.equal((await elif.post("/api/reports", { post_id: 1, comment_id: 1 })).status, 400);
  assert.equal((await elif.post("/api/reports", { post_id: 9999 })).status, 404);
  assert.equal((await elif.post("/api/reports", { comment_id: 9999 })).status, 404);
  assert.equal((await elif.post("/api/reports", { post_id: "abc" })).status, 404);
});
