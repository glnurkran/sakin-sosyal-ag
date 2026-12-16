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

const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString().replace(/\.\d{3}Z$/, "Z");

function addPostWithComment({ ownerId, commenterId, commentMsAgo }) {
  const postId = Number(ctx.db.prepare("INSERT INTO posts (user_id, hobby_id, content, created_at) VALUES (?, 1, 'Deneme gönderisi', ?)")
    .run(ownerId, iso(3 * 3600 * 1000)).lastInsertRowid);
  ctx.db.prepare("INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, 'Deneme yorumu', ?)")
    .run(postId, commenterId, iso(commentMsAgo));
  return postId;
}

test("oturumsuz 401", async () => {
  assert.equal((await ctx.client().get("/api/notifications/dot")).status, 401);
  assert.equal((await ctx.client().post("/api/notifications/seen")).status, 401);
});

test("bekleyen gelen istek varsa requests true, yoksa false", async () => {
  const deniz = await as(DEMO.email);
  // Demo verisinde Mert, Deniz'in bugünkü gönderisine 30 dk önce yorum yazmış
  assert.deepEqual((await deniz.get("/api/notifications/dot")).body.data, { requests: true, comments: true });
  const elif = await as("elif@ornek.com");
  assert.deepEqual((await elif.get("/api/notifications/dot")).body.data, { requests: false, comments: false });
});

test("son görülmeden sonra başkasının yorumu comments true; seen sonrası false", async () => {
  const ayse = await as("ayse@ornek.com");
  // Ayşe'nin last_seen_at'i demo verisinde 24 saat önce; 1 saat önceki yorum yeni sayılır.
  addPostWithComment({ ownerId: 2, commenterId: 3, commentMsAgo: 3600 * 1000 });
  assert.equal((await ayse.get("/api/notifications/dot")).body.data.comments, true);

  const seen = await ayse.post("/api/notifications/seen");
  assert.equal(seen.status, 204);
  assert.equal((await ayse.get("/api/notifications/dot")).body.data.comments, false);

  const lastSeen = ctx.db.prepare("SELECT last_seen_at FROM users WHERE id = 2").get().last_seen_at;
  assert.match(lastSeen, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
});

test("kendi gönderisine kendi yorumu ve eski yorum nokta yakmaz", async () => {
  const mert = await as("mert@ornek.com");
  addPostWithComment({ ownerId: 3, commenterId: 3, commentMsAgo: 60 * 1000 });
  addPostWithComment({ ownerId: 3, commenterId: 2, commentMsAgo: 48 * 3600 * 1000 });
  assert.equal((await mert.get("/api/notifications/dot")).body.data.comments, false);
});
