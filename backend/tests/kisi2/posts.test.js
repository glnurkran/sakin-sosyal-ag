import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer, DEMO } from "../helpers.js";

let ctx;
before(async () => { ctx = await startTestServer(); });
after(async () => { await ctx.close(); });

async function as(email) {
  const c = ctx.client();
  const res = await c.post("/api/auth/login", { email, password: DEMO.password });
  assert.equal(res.status, 200);
  return c;
}

// Demo gönderileri "şu andan kaç saat önce" diye tarihlendiği için bazı demo kişilerin bugünkü hakkı
// testin çalıştığı saate göre değişir. Hak testleri bu yüzden bugün hiç paylaşmamış yeni kişilerle yapılır.
let newUserCount = 0;
async function newWriter(hobby_ids = [2, 3]) {
  newUserCount += 1;
  const c = ctx.client();
  const res = await c.post("/api/auth/register", {
    name: `Yazar ${"abcdefghij"[newUserCount % 10]}`,
    username: `yazar${newUserCount}`,
    email: `yazar${newUserCount}@ornek.com`,
    password: "Gizli1234",
    hobby_ids,
  });
  assert.equal(res.status, 201);
  c.id = res.body.data.id;
  return c;
}

const POST_KEYS = [
  "author", "can_comment", "content", "created_at", "has_new_comments", "hobby", "id",
  "image_url", "images", "is_edited", "is_mine", "is_saved", "link", "my_reaction", "reaction_counts",
].sort();

test("oturumsuz gönderi adresleri 401", async () => {
  const c = ctx.client();
  assert.equal((await c.get("/api/posts/quota")).status, 401);
  assert.equal((await c.post("/api/posts", { hobby_id: 1, content: "x" })).status, 401);
  assert.equal((await c.get("/api/posts/1")).status, 401);
});

test("demo: Deniz bugün 1 gönderi paylaşmış, hakkı 1/2", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/posts/quota");
  assert.deepEqual(res.body.data, { limit: 2, used: 1, left: 1 });
});

test("kendi gönderisi: tepki sayıları ve yeni yorum bilgisi görünür", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/posts/2");
  assert.equal(res.status, 200);
  const post = res.body.data;
  assert.deepEqual(Object.keys(post).sort(), POST_KEYS);
  assert.deepEqual(post.author, { id: 1, name: "Deniz Arslan", username: "deniz", photo_url: null });
  assert.deepEqual(post.hobby, { id: 2, name: "Müzik", slug: "muzik" });
  assert.equal(post.is_mine, true);
  assert.equal(post.is_edited, true);
  assert.deepEqual(post.reaction_counts, { onerdim: 3, ilham_aldim: 1, denemek_istiyorum: 0 });
  assert.equal(post.can_comment, true);
  assert.equal(post.image_url, null);
  // Post 1'e 30 dk önce Mert yorum yazdı; Deniz'in son görülmesi 24 saat önce
  assert.equal((await deniz.get("/api/posts/1")).body.data.has_new_comments, true);
  // Post 2'deki yorumlar 26–27 saat önce, son görülmeden eski
  assert.equal(post.has_new_comments, false);
});

test("başkasının gönderisi: sayılar null, benim tepkim görünür, arkadaş değilse yorum kapalı", async () => {
  const deniz = await as(DEMO.email);
  const ayse = (await deniz.get("/api/posts/3")).body.data;
  assert.equal(ayse.is_mine, false);
  assert.equal(ayse.reaction_counts, null);
  assert.equal(ayse.has_new_comments, false);
  assert.equal(ayse.my_reaction, "ilham_aldim");
  assert.equal(ayse.can_comment, true);

  const elif = (await deniz.get("/api/posts/23")).body.data;
  assert.equal(elif.my_reaction, null);
  assert.equal(elif.can_comment, false);
});

test("olmayan gönderi 404", async () => {
  const deniz = await as(DEMO.email);
  assert.equal((await deniz.get("/api/posts/9999")).status, 404);
  assert.equal((await deniz.get("/api/posts/abc")).status, 404);
});

test("gönderi oluşturma: doğrulama hataları", async () => {
  const mert = await newWriter([2, 3]);
  const empty = await mert.post("/api/posts", { hobby_id: 2, content: "   " });
  assert.equal(empty.status, 400);
  assert.ok(empty.body.error.fields.content);

  const long = await mert.post("/api/posts", { hobby_id: 2, content: "x".repeat(501) });
  assert.equal(long.status, 400);

  const notMine = await mert.post("/api/posts", { hobby_id: 1, content: "Kitap hobim yok" });
  assert.equal(notMine.status, 400);
  assert.equal(notMine.body.error.fields.hobby_id, "Gönderi için kendi hobilerinden birini seçmelisin.");

  const bad = await mert.post("/api/posts", { hobby_id: 2, content: "Bu şarkı aptal gibi" });
  assert.equal(bad.status, 422);
  assert.equal(bad.body.error.code, "INAPPROPRIATE_CONTENT");

  assert.deepEqual((await mert.get("/api/posts/quota")).body.data, { limit: 2, used: 0, left: 2 });
});

test("gönderi oluşturma: 201 Post, boşluklar kırpılır; 3. gönderi DAILY_LIMIT; silmek hakkı geri verir", async () => {
  const mert = await newWriter([2, 3]);
  const first = await mert.post("/api/posts", { hobby_id: 2, content: "  Yeni bir plak aldım.  " });
  assert.equal(first.status, 201);
  assert.equal(first.body.data.content, "Yeni bir plak aldım.");
  assert.equal(first.body.data.is_mine, true);
  assert.equal(first.body.data.is_edited, false);
  assert.deepEqual(first.body.data.reaction_counts, { onerdim: 0, ilham_aldim: 0, denemek_istiyorum: 0 });
  assert.match(first.body.data.created_at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);

  const second = await mert.post("/api/posts", { hobby_id: "3", content: "Koşu" });
  assert.equal(second.status, 201);

  const third = await mert.post("/api/posts", { hobby_id: 3, content: "Bir tane daha" });
  assert.equal(third.status, 429);
  assert.equal(third.body.error.code, "DAILY_LIMIT");
  assert.equal(third.body.error.message, "Bugünkü hakların doldu, yarın görüşürüz.");

  const removed = await mert.del(`/api/posts/${second.body.data.id}`);
  assert.equal(removed.status, 204);
  assert.deepEqual((await mert.get("/api/posts/quota")).body.data, { limit: 2, used: 1, left: 1 });
  assert.equal((await mert.get(`/api/posts/${second.body.data.id}`)).status, 404);
});

test("günlük sınır Türkiye saatine göre: dün (TR) paylaşılanlar sayılmaz", async () => {
  const writer = await newWriter([3]);
  const HOUR = 3600 * 1000;
  const toIso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
  // Türkiye'de bugünün 00:00'ı (UTC+3): TR tarihinin gece yarısı, UTC'de 3 saat önce
  const trToday = new Date(Date.now() + 3 * HOUR).toISOString().slice(0, 10);
  const trMidnight = Date.parse(`${trToday}T00:00:00Z`) - 3 * HOUR;
  const insert = ctx.db.prepare("INSERT INTO posts (user_id, hobby_id, content, created_at) VALUES (?, 3, 'Deneme', ?)");

  // TR gece yarısından 30 dk önce (dün) paylaşılan iki gönderi bugünün hakkını etkilemez
  insert.run(writer.id, toIso(trMidnight - 0.5 * HOUR));
  insert.run(writer.id, toIso(trMidnight - 0.5 * HOUR));
  assert.deepEqual((await writer.get("/api/posts/quota")).body.data, { limit: 2, used: 0, left: 2 });

  // TR gece yarısından 1 dk sonra paylaşılan gönderi bugüne sayılır (UTC'de hâlâ "dün" olsa bile)
  insert.run(writer.id, toIso(trMidnight + 60 * 1000));
  assert.deepEqual((await writer.get("/api/posts/quota")).body.data, { limit: 2, used: 1, left: 1 });
});

test("düzenleme: yalnızca sahibi; is_edited olur, created_at değişmez", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  const before = (await deniz.get("/api/posts/1")).body.data;

  const forbidden = await ayse.patch("/api/posts/1", { content: "Başkasının gönderisi" });
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.error.code, "FORBIDDEN");

  const edited = await deniz.patch("/api/posts/1", { content: "Tutunamayanlar, ikinci gün." });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.content, "Tutunamayanlar, ikinci gün.");
  assert.equal(edited.body.data.is_edited, true);
  assert.equal(edited.body.data.created_at, before.created_at);
  assert.deepEqual(edited.body.data.hobby, before.hobby);

  const hobby = await deniz.patch("/api/posts/1", { hobby_id: 4 });
  assert.equal(hobby.body.data.hobby.slug, "film-dizi");

  assert.equal((await deniz.patch("/api/posts/1", { hobby_id: 3 })).status, 400);
  assert.equal((await deniz.patch("/api/posts/1", {})).status, 400);
  assert.equal((await deniz.patch("/api/posts/1", { content: "salak" })).status, 422);
  assert.equal((await deniz.patch("/api/posts/9999", { content: "x" })).status, 404);
});

test("silme: başkasının gönderisi 403; tepki ve yorumlar da silinir", async () => {
  const deniz = await as(DEMO.email);
  const ayse = await as("ayse@ornek.com");
  assert.equal((await ayse.del("/api/posts/2")).status, 403);

  assert.ok(ctx.db.prepare("SELECT COUNT(*) AS c FROM reactions WHERE post_id = 2").get().c > 0);
  assert.equal((await deniz.del("/api/posts/2")).status, 204);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM reactions WHERE post_id = 2").get().c, 0);
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM comments WHERE post_id = 2").get().c, 0);
});
