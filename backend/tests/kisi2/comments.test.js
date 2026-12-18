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
  assert.deepEqual(Object.keys(first).sort(), [
    "author", "content", "created_at", "id", "is_edited", "is_mine", "like_count", "liked_by_me", "parent_id", "reply_to",
  ]);
  assert.equal(first.parent_id, null);
  assert.equal(first.reply_to, null);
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

test("yorumu yazarı ve gönderinin sahibi siler, başkası silemez", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  const mert = await as("mert@ornek.com");
  // Gönderi 2 Deniz'in. Mert yazar; ne Ayşe silebilir, ne de Mert Deniz'in yorumunu; Deniz ise siler
  const byMert = (await mert.post("/api/posts/2/comments", { content: "Silinecek yorum" })).body.data;
  assert.equal((await ayse.del(`/api/comments/${byMert.id}`)).status, 403);
  const byDeniz = (await deniz.post("/api/posts/2/comments", { content: "Sahibinin yorumu" })).body.data;
  assert.equal((await mert.del(`/api/comments/${byDeniz.id}`)).status, 403);
  // Sahibi siler ama başkasının yorumunu düzenleyemez
  assert.equal((await deniz.patch(`/api/comments/${byMert.id}`, { content: "Değişti" })).status, 403);
  assert.equal((await deniz.del(`/api/comments/${byMert.id}`)).status, 204);
  assert.equal((await deniz.del(`/api/comments/${byDeniz.id}`)).status, 204);

  // Yorum 1: Ayşe'nin Deniz'in gönderisine yazdığı
  const notMine = await mert.del("/api/comments/1");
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

/* Yanıtlar ve beğeniler ------------------------------------------------------ */

test("yanıt: en üstteki yoruma bağlanır, yanıtlanan kişi reply_to'da; yanıta yanıt yine en üste bağlanır", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  const top = (await ayse.post("/api/posts/2/comments", { content: "Yanıtlanacak yorum" })).body.data;

  const reply = await deniz.post("/api/posts/2/comments", { content: "Teşekkürler!", parent_id: top.id });
  assert.equal(reply.status, 201);
  assert.equal(reply.body.data.parent_id, top.id);
  assert.equal(reply.body.data.reply_to.username, "ayse");

  const nested = await ayse.post("/api/posts/2/comments", { content: "Rica ederim", parent_id: reply.body.data.id });
  assert.equal(nested.status, 201);
  assert.equal(nested.body.data.parent_id, top.id, "yanıta yanıt yine en üstteki yoruma bağlanır");
  assert.equal(nested.body.data.reply_to.username, "deniz");

  const list = (await deniz.get("/api/posts/2/comments")).body.data;
  assert.ok(list.some((c) => c.id === nested.body.data.id && c.parent_id === top.id));
});

test("yanıt: başka gönderinin ya da olmayan yorumun altına yazılamaz", async () => {
  const deniz = await as(DEMO.email);
  const otherPostComment = Number(ctx.db.prepare("SELECT id FROM comments WHERE post_id <> 2 LIMIT 1").get().id);
  for (const parent_id of [otherPostComment, 999999, "abc"]) {
    const res = await deniz.post("/api/posts/2/comments", { content: "Yanıt", parent_id });
    assert.equal(res.status, 400, String(parent_id));
    assert.equal(res.body.error.code, "VALIDATION");
    assert.ok(res.body.error.fields.parent_id);
  }
});

test("en üstteki yorum silinince yanıtları da silinir", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  const top = (await ayse.post("/api/posts/2/comments", { content: "Silinecek yorum" })).body.data;
  const reply = (await deniz.post("/api/posts/2/comments", { content: "Buna yanıt", parent_id: top.id })).body.data;
  assert.equal((await ayse.del(`/api/comments/${top.id}`)).status, 204);
  const ids = (await deniz.get("/api/posts/2/comments")).body.data.map((c) => c.id);
  assert.ok(!ids.includes(top.id) && !ids.includes(reply.id));
});

test("yorum beğenisi: beğen/geri al; sayıyı yalnızca yorumun sahibi görür", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  const mine = (await ayse.post("/api/posts/2/comments", { content: "Beğenilecek yorum" })).body.data;
  assert.equal(mine.like_count, 0);
  assert.equal(mine.liked_by_me, false);

  const liked = await deniz.put(`/api/comments/${mine.id}/like`);
  assert.equal(liked.status, 200);
  assert.equal(liked.body.data.liked_by_me, true);
  assert.equal(liked.body.data.like_count, null, "başkası sayıyı görmez");
  assert.equal((await deniz.put(`/api/comments/${mine.id}/like`)).status, 200, "ikinci kez beğenmek bir şey değiştirmez");

  const seenByOwner = (await ayse.get("/api/posts/2/comments")).body.data.find((c) => c.id === mine.id);
  assert.equal(seenByOwner.like_count, 1);
  assert.equal(seenByOwner.liked_by_me, false);

  const unliked = await deniz.del(`/api/comments/${mine.id}/like`);
  assert.equal(unliked.status, 200);
  assert.equal(unliked.body.data.liked_by_me, false);
  assert.equal((await ayse.get("/api/posts/2/comments")).body.data.find((c) => c.id === mine.id).like_count, 0);
});

test("yorum beğenisi: yorumları göremeyen beğenemez; olmayan yorum 404; oturumsuz 401", async () => {
  const elif = await as("elif@ornek.com");
  const commentId = (await (await as(DEMO.email)).get("/api/posts/2/comments")).body.data[0].id;
  const res = await elif.put(`/api/comments/${commentId}/like`);
  assert.equal(res.status, 403);
  assert.equal(res.body.error.code, "NOT_FRIEND");
  assert.equal((await elif.put("/api/comments/999999/like")).status, 404);
  assert.equal((await ctx.client().put(`/api/comments/${commentId}/like`)).status, 401);
});
