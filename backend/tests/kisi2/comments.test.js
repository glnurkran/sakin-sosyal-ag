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

test("oturumsuz yorum adresleri 401", async () => {
  const c = ctx.client();
  assert.equal((await c.get("/api/posts/2/comments")).status, 401);
  assert.equal((await c.post("/api/posts/2/comments", { content: "x" })).status, 401);
  assert.equal((await c.del("/api/comments/1")).status, 401);
});

test("sahibi yorumları eskiden yeniye görür; Comment biçimi", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/posts/2/comments");
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 2);
  const [first, second] = res.body.data;
  assert.deepEqual(Object.keys(first).sort(), ["author", "content", "created_at", "id", "is_edited", "is_mine"]);
  assert.equal(first.author.username, "ayse");
  assert.equal(first.is_mine, false);
  assert.equal(second.author.username, "deniz");
  assert.equal(second.is_mine, true);
  assert.ok(first.created_at <= second.created_at);
});

test("arkadaş olmayan yorumları göremez (boş liste) ve yazamaz (NOT_FRIEND)", async () => {
  const elif = await as("elif@ornek.com");
  const list = await elif.get("/api/posts/2/comments");
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.data, []);
  const write = await elif.post("/api/posts/2/comments", { content: "Merhaba" });
  assert.equal(write.status, 403);
  assert.equal(write.body.error.code, "NOT_FRIEND");
  assert.equal(write.body.error.message, "Yorumlar yalnızca arkadaşlara açık.");
});

test("arkadaş yorum yazar: 201 Comment, kırpılır; sahibinde yeni yorum işareti yanar", async () => {
  const deniz = await as(DEMO.email);
  await deniz.post("/api/notifications/seen");
  assert.equal((await deniz.get("/api/posts/2")).body.data.has_new_comments, false);

  const mert = await as("mert@ornek.com");
  const res = await mert.post("/api/posts/2/comments", { content: "  Ben de dinledim!  " });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.content, "Ben de dinledim!");
  assert.equal(res.body.data.is_mine, true);
  assert.equal(res.body.data.author.username, "mert");

  // Yorum, "görüldü" ile aynı saniyede yazılmış olabilir; zamanı bir saniye ileri alarak kesinleştir
  ctx.db.prepare("UPDATE comments SET created_at = strftime('%Y-%m-%dT%H:%M:%SZ','now','+1 second') WHERE id = ?").run(res.body.data.id);
  assert.equal((await deniz.get("/api/posts/2")).body.data.has_new_comments, true);
  assert.equal((await deniz.get("/api/notifications/dot")).body.data.comments, true);
});

test("sahibi kendi gönderisine yorum yazabilir; doğrulama ve süzgeç", async () => {
  const deniz = await as(DEMO.email);
  assert.equal((await deniz.post("/api/posts/1/comments", { content: "Not: 120. sayfadayım." })).status, 201);
  const empty = await deniz.post("/api/posts/1/comments", { content: "   " });
  assert.equal(empty.status, 400);
  assert.equal(empty.body.error.code, "VALIDATION");
  assert.equal((await deniz.post("/api/posts/1/comments", { content: "x".repeat(301) })).status, 400);
  const bad = await deniz.post("/api/posts/1/comments", { content: "Ne salak bir gün" });
  assert.equal(bad.status, 422);
  assert.equal(bad.body.error.code, "INAPPROPRIATE_CONTENT");
  assert.equal((await deniz.post("/api/posts/9999/comments", { content: "x" })).status, 404);
});

test("kişi yalnızca kendi yorumunu siler", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  // Yorum 1: Ayşe'nin Deniz'in gönderisine yazdığı
  const notMine = await deniz.del("/api/comments/1");
  assert.equal(notMine.status, 403);
  assert.equal(notMine.body.error.code, "FORBIDDEN");
  assert.equal((await ayse.del("/api/comments/1")).status, 204);
  assert.equal((await ayse.del("/api/comments/1")).status, 404);
});

test("yorum düzenleme: yalnızca sahibi; is_edited olur, sıra değişmez", async () => {
  const deniz = await as(DEMO.email);
  const mert = await as("mert@ornek.com");
  // Yorum 4: Mert'in Deniz'in bugünkü gönderisine yazdığı
  const before = (await deniz.get("/api/posts/1/comments")).body.data.find((c) => c.id === 4);
  assert.equal(before.is_edited, false);

  const notMine = await deniz.patch("/api/comments/4", { content: "Başkasının yorumu" });
  assert.equal(notMine.status, 403);
  assert.equal(notMine.body.error.code, "FORBIDDEN");

  const edited = await mert.patch("/api/comments/4", { content: "  Kolay gelsin, keyifli okumalar.  " });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.content, "Kolay gelsin, keyifli okumalar.");
  assert.equal(edited.body.data.is_edited, true);
  assert.equal(edited.body.data.is_mine, true);
  assert.equal(edited.body.data.created_at, before.created_at);

  assert.equal((await mert.patch("/api/comments/4", { content: "  " })).status, 400);
  assert.equal((await mert.patch("/api/comments/4", { content: "aptal" })).status, 422);
  assert.equal((await mert.patch("/api/comments/9999", { content: "x" })).status, 404);
});

test("yorum düzenleme: arkadaşlık bittiyse NOT_FRIEND", async () => {
  const deniz = await as(DEMO.email);
  const mert = await as("mert@ornek.com");
  const created = await mert.post("/api/posts/2/comments", { content: "Bir yorum" });
  assert.equal(created.status, 201);
  assert.equal((await deniz.del("/api/friends/3")).status, 204);
  const res = await mert.patch(`/api/comments/${created.body.data.id}`, { content: "Düzeltilmiş" });
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, "NOT_FRIEND");
});
