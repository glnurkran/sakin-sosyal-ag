import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { startTestServer, DEMO } from "../helpers.js";

// Testler internete çıkmaz: Spotify'a giden istekler burada yanıtlanır, gerisi test sunucusuna gider.
const realFetch = globalThis.fetch;
const COVER = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
let spotify;
const calls = [];
globalThis.fetch = (input, init) => {
  const url = new URL(String(input));
  if (url.hostname === "127.0.0.1") return realFetch(input, init);
  calls.push(url.href);
  return Promise.resolve().then(() => spotify(url));
};
const answer = (title, thumbnail_url = "https://image-cdn-fa.spotifycdn.com/image/abc") => (url) =>
  url.pathname === "/oembed"
    ? Response.json({ title, thumbnail_url })
    : new Response(COVER, { headers: { "content-type": "image/jpeg" } });

const TRACK = "https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC";
const ALBUM = "https://open.spotify.com/album/6N9PS4QXF1D0OWPk0Sxtb4";

let ctx;
let deniz;
let uploads;
before(async () => {
  ctx = await startTestServer();
  ({ UPLOADS_DIR: uploads } = await import("../../src/services/images.service.js"));
  deniz = ctx.client();
  await deniz.post("/api/auth/login", DEMO);
});
after(async () => { await ctx.close(); globalThis.fetch = realFetch; });
beforeEach(() => {
  ctx.db.prepare("DELETE FROM posts WHERE user_id = 1 AND id > 26").run(); // günlük hak her testte açık kalsın
  calls.length = 0;
  spotify = answer("Bir Şarkı");
});

const fileOf = (post) => join(uploads, post.link.image_url.slice("/uploads/".length));
const share = async (content) => {
  const res = await deniz.post("/api/posts", { hobby_id: 2, content });
  assert.equal(res.status, 201);
  return res.body.data;
};

test("Spotify bağlantısı kart olur: ad ve kapak saklanır, izleme eki atılır", async () => {
  const post = await share(`Bunu dinleyin ${TRACK.replace(".com/", ".com/intl-tr/")}?si=gizli123 çok güzel`);
  assert.equal(post.link.url, TRACK);
  assert.equal(post.link.title, "Bir Şarkı");
  assert.match(post.link.image_url, /^\/uploads\/[a-f0-9]{32}\.jpg$/);
  assert.ok(existsSync(fileOf(post)));
  assert.ok(calls.every((url) => !url.includes("gizli123")));
  // Sonraki okumalarda Spotify'a yeniden sorulmaz
  calls.length = 0;
  assert.deepEqual((await deniz.get(`/api/posts/${post.id}`)).body.data.link, post.link);
  assert.equal(calls.length, 0);
});

test("bağlantı yoksa ya da başka siteyse Spotify'a gidilmez", async () => {
  assert.equal((await share("Bağlantısız")).link, null);
  ctx.db.prepare("DELETE FROM posts WHERE user_id = 1 AND id > 26").run();
  assert.equal((await share("https://ornek.com/?u=open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")).link, null);
  assert.equal(calls.length, 0);
});

test("Spotify yanıt vermezse ya da hata dönerse gönderi yine paylaşılır", async () => {
  for (const fail of [() => { throw new TypeError("bağlantı yok"); }, () => new Response("yok", { status: 404 }), () => new Response("<html>")]) {
    ctx.db.prepare("DELETE FROM posts WHERE user_id = 1 AND id > 26").run();
    spotify = fail;
    const post = await share(`Dinle ${TRACK}`);
    assert.equal(post.link, null);
    assert.equal(post.content, `Dinle ${TRACK}`);
  }
});

test("kapak yalnızca Spotify'ın görsel sunucusundan indirilir; resim değilse kart resimsiz kalır", async () => {
  for (const address of ["https://kotu.example/a.jpg", "http://i.scdn.co/a.jpg", "https://spotifycdn.com.kotu.example/a.jpg", "http://127.0.0.2/a.jpg"]) {
    ctx.db.prepare("DELETE FROM posts WHERE user_id = 1 AND id > 26").run();
    calls.length = 0;
    spotify = answer("Şarkı", address);
    const post = await share(TRACK);
    assert.equal(post.link.title, "Şarkı");
    assert.equal(post.link.image_url, null);
    assert.equal(calls.length, 1, address);
  }
  ctx.db.prepare("DELETE FROM posts WHERE user_id = 1 AND id > 26").run();
  spotify = (url) => (url.pathname === "/oembed"
    ? Response.json({ title: "Şarkı", thumbnail_url: "https://i.scdn.co/image/a" })
    : new Response("<script>", { headers: { "content-type": "image/jpeg" } }));
  assert.equal((await share(TRACK)).link.image_url, null);
});

test("düzenleme: aynı şarkıda yeniden sorulmaz, şarkı değişince kart ve dosya değişir, bağlantı kalkınca silinir", async () => {
  const post = await share(`Dinle ${TRACK}`);
  const first = fileOf(post);
  calls.length = 0;
  const same = (await deniz.patch(`/api/posts/${post.id}`, { content: `Mutlaka dinle ${TRACK}` })).body.data;
  assert.deepEqual(same.link, post.link);
  assert.equal(calls.length, 0);

  spotify = answer("Bir Albüm");
  const other = (await deniz.patch(`/api/posts/${post.id}`, { content: ALBUM })).body.data;
  assert.equal(other.link.title, "Bir Albüm");
  assert.equal(existsSync(first), false);
  assert.ok(existsSync(fileOf(other)));

  const none = (await deniz.patch(`/api/posts/${post.id}`, { content: "Vazgeçtim" })).body.data;
  assert.equal(none.link, null);
  assert.equal(existsSync(fileOf(other)), false);
});

test("gönderi silinince kapak dosyası da silinir", async () => {
  const post = await share(TRACK);
  const file = fileOf(post);
  assert.equal((await deniz.del(`/api/posts/${post.id}`)).status, 204);
  assert.equal(existsSync(file), false);
});

test("aynı anda gönderilen iki istek günlük sınırı aşamaz", async () => {
  // Deniz'in bugün tek hakkı var (demo gönderisi 1/2)
  const results = await Promise.all([1, 2].map((n) => deniz.post("/api/posts", { hobby_id: 2, content: `${n} ${TRACK}` })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 429]);
});
