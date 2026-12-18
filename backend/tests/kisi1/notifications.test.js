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
  assert.deepEqual((await deniz.get("/api/notifications/dot")).body.data, { requests: true, comments: true, accepted: false, reactions: true });
  const elif = await as("elif@ornek.com");
  assert.deepEqual((await elif.get("/api/notifications/dot")).body.data, { requests: false, comments: false, accepted: false, reactions: false });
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

test("bildirim listesi: istek, yorum ve kabul; yeniden eskiye; yeni olanlar işaretli", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/notifications");
  assert.equal(res.status, 200);
  const items = res.body.data;
  for (const n of items) {
    assert.deepEqual(Object.keys(n).sort(), ["created_at", "excerpt", "id", "is_new", "post_id", "reaction_type", "request_status", "type", "user"]);
  }
  for (let i = 1; i < items.length; i += 1) assert.ok(items[i - 1].created_at >= items[i].created_at);

  // Can'ın bekleyen isteği (20 saat önce, son görülmeden yeni)
  const request = items.find((n) => n.type === "istek");
  assert.equal(request.user.username, "can");
  assert.equal(request.is_new, true);
  assert.equal(request.post_id, null);
  assert.equal(request.request_status, "bekliyor");
  assert.ok(items.filter((n) => n.type !== "istek").every((n) => n.request_status === null));

  // Mert'in bugünkü gönderiye yorumu: yeni, gönderiye bağlı, kısa alıntı
  const comment = items.find((n) => n.type === "yorum" && n.user.username === "mert");
  assert.equal(comment.post_id, 1);
  assert.equal(comment.is_new, true);
  assert.ok(comment.excerpt.length > 0 && comment.excerpt.length <= 80);

  // Kendi yorumlarım listede olmaz
  assert.ok(items.every((n) => n.user.username !== "deniz"));
});

test("kabul edilen istek isteği gönderene bildirim olur ve noktayı yakar", async () => {
  const elif = await as("elif@ornek.com");
  await elif.post("/api/notifications/seen");
  // Görüldü ile aynı saniyede kabul edilmesin diye görüldü zamanını bir saniye geri al
  ctx.db.prepare("UPDATE users SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 second') WHERE id = 6").run();
  const sent = await elif.post("/api/friends/requests", { receiver_id: 4 });
  const can = await as("can@ornek.com");
  assert.equal((await can.post(`/api/friends/requests/${sent.body.data.id}/accept`)).status, 204);

  assert.equal((await elif.get("/api/notifications/dot")).body.data.accepted, true);
  const accepted = (await elif.get("/api/notifications")).body.data.find((n) => n.type === "kabul");
  assert.equal(accepted.user.username, "can");
  assert.equal(accepted.is_new, true);

  await elif.post("/api/notifications/seen");
  ctx.db.prepare("UPDATE users SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%SZ','now','+1 second') WHERE id = 6").run();
  assert.equal((await elif.get("/api/notifications/dot")).body.data.accepted, false);
  assert.equal((await elif.get("/api/notifications")).body.data.find((n) => n.type === "kabul").is_new, false);
});

test("kabul ettiğim istek bildirim listesinden düşmez, durumu kabul olur", async () => {
  const deniz = await as(DEMO.email);
  const before = (await deniz.get("/api/notifications")).body.data.find((n) => n.type === "istek" && n.user.username === "can");
  assert.equal(before.request_status, "bekliyor");
  const requestId = Number(before.id.replace("istek-", ""));
  assert.equal((await deniz.post(`/api/friends/requests/${requestId}/accept`)).status, 204);

  const after = (await deniz.get("/api/notifications")).body.data.find((n) => n.id === before.id);
  assert.ok(after, "kabul edilen istek listede kalmalı");
  assert.equal(after.request_status, "kabul");
  assert.equal(after.created_at, before.created_at);
  // Bekleyen istek kalmadığı için "Arkadaşlar" noktası söner
  assert.equal((await deniz.get("/api/notifications/dot")).body.data.requests, false);
});

test("yorumuma yanıt gelince yanıtlanan kişiye 'yanit' bildirimi gider; gönderi sahibine çift bildirim gitmez", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  await ayse.post("/api/notifications/seen");
  ctx.db.prepare("UPDATE users SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 second') WHERE id = 2").run();

  // Ayşe, Deniz'in gönderisine yorum yazar; Deniz yanıtlar
  const top = (await ayse.post("/api/posts/2/comments", { content: "Bildirim için yorum" })).body.data;
  const reply = (await deniz.post("/api/posts/2/comments", { content: "Bildirim için yanıt", parent_id: top.id })).body.data;

  const ayseItems = (await ayse.get("/api/notifications")).body.data;
  const note = ayseItems.find((n) => n.id === `yanit-${reply.id}`);
  assert.ok(note, "Ayşe yanıt bildirimini görür");
  assert.equal(note.type, "yanit");
  assert.equal(note.user.username, "deniz");
  assert.equal(note.post_id, 2);
  assert.equal(note.excerpt, "Bildirim için yanıt");
  assert.equal(note.is_new, true);
  assert.equal((await ayse.get("/api/notifications/dot")).body.data.comments, true);

  // Deniz kendi yanıtı için bildirim almaz
  const denizItems = (await deniz.get("/api/notifications")).body.data;
  assert.ok(!denizItems.some((n) => n.id === `yanit-${reply.id}` || n.id === `yorum-${reply.id}`));

  // Ayşe, Deniz'in yanıtına karşılık verirse Deniz (gönderi sahibi) yalnızca 'yanit' alır, 'yorum' almaz
  const back = (await ayse.post("/api/posts/2/comments", { content: "Karşılık", parent_id: reply.id })).body.data;
  const again = (await deniz.get("/api/notifications")).body.data;
  assert.ok(again.some((n) => n.id === `yanit-${back.id}`));
  assert.ok(!again.some((n) => n.id === `yorum-${back.id}`));
});

test("gönderime tepki gelince 'tepki' bildirimi ve nokta; kendi tepkim sayılmaz; geri alınca kalkar", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  const post = Number(ctx.db.prepare("INSERT INTO posts (user_id, hobby_id, content) VALUES (1, 1, 'Tepki bildirimi denemesi')").run().lastInsertRowid);
  const seenNow = () => ctx.db.prepare("UPDATE users SET last_seen_at = strftime('%Y-%m-%dT%H:%M:%SZ','now','-1 second') WHERE id = 1").run();
  ctx.db.prepare("UPDATE reactions SET created_at = '2026-01-01T00:00:00Z'").run();
  seenNow();
  const dot = async () => (await deniz.get("/api/notifications/dot")).body.data.reactions;
  const note = async () => (await deniz.get("/api/notifications")).body.data.find((n) => n.type === "tepki" && n.post_id === post);

  await deniz.put(`/api/posts/${post}/reaction`, { type: "onerdim" });
  assert.equal(await dot(), false);
  assert.equal(await note(), undefined);

  await ayse.put(`/api/posts/${post}/reaction`, { type: "ilham_aldim" });
  assert.equal(await dot(), true);
  const item = await note();
  assert.equal(item.user.username, "ayse");
  assert.equal(item.reaction_type, "ilham_aldim");
  assert.equal(item.excerpt, "Tepki bildirimi denemesi");
  assert.equal(item.is_new, true);

  await ayse.del(`/api/posts/${post}/reaction`);
  assert.equal(await dot(), false);
  assert.equal(await note(), undefined);
});

test("30 günden eski bildirimler listelenmez", async () => {
  const zeynep = await as("zeynep@ornek.com");
  const postId = Number(ctx.db.prepare("INSERT INTO posts (user_id, hobby_id, content, created_at) VALUES (5, 1, 'Eski', '2020-01-01T00:00:00Z')").run().lastInsertRowid);
  ctx.db.prepare("INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, 2, 'Çok eski yorum', '2020-01-02T00:00:00Z')").run(postId);
  const items = (await zeynep.get("/api/notifications")).body.data;
  assert.ok(items.every((n) => n.post_id !== postId));
});
