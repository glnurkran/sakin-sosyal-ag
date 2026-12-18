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

const KITAP = { id: 1, name: "Kitap", slug: "kitap" };
const MUZIK = { id: 2, name: "Müzik", slug: "muzik" };
const FILM = { id: 4, name: "Film/Dizi", slug: "film-dizi" };

test("oturumsuz kullanıcı adresleri 401", async () => {
  for (const path of ["/api/users/ayse", "/api/users/search?q=ay", "/api/users/suggestions"]) {
    const res = await ctx.client().get(path);
    assert.equal(res.status, 401, path);
  }
});

test("profil: arkadaşın profili, ortak hobiler ve arkadaş sayısı", async () => {
  const res = await deniz.get("/api/users/ayse");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, {
    id: 2,
    name: "Ayşe Yılmaz",
    username: "ayse",
    bio: "Öykü okurum, eski filmleri severim.",
    photo_url: null,
    cover: "yaprak",
    hobbies: [KITAP, FILM],
    common_hobbies: [KITAP, FILM],
    friend_count: 2,
    friendship: { status: "arkadas", request_id: null },
  });
});

test("profil: beş arkadaşlık durumu", async () => {
  const status = async (username) => (await deniz.get(`/api/users/${username}`)).body.data.friendship;
  assert.deepEqual(await status("deniz"), { status: "kendisi", request_id: null });
  assert.deepEqual(await status("mert"), { status: "arkadas", request_id: null });
  assert.deepEqual(await status("can"), { status: "istek_geldi", request_id: 4 });
  assert.deepEqual(await status("zeynep"), { status: "istek_gonderildi", request_id: 5 });
  assert.deepEqual(await status("elif"), { status: "yok", request_id: null });
});

test("profil: kendi profilinde ortak hobi boş; büyük harfli kullanıcı adı da bulunur", async () => {
  const res = await deniz.get("/api/users/DENIZ");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.common_hobbies, []);
  assert.deepEqual(res.body.data.hobbies, [KITAP, MUZIK, FILM]);
});

test("profil: olmayan kullanıcı 404", async () => {
  const res = await deniz.get("/api/users/yokboylebiri");
  assert.equal(res.status, 404);
  assert.equal(res.body.error.code, "NOT_FOUND");
});

test("arama: en az 2 karakter", async () => {
  const res = await deniz.get("/api/users/search?q=a");
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "VALIDATION");
  assert.ok(res.body.error.fields.q);
});

test("arama: ad veya kullanıcı adı, Türkçe büyük/küçük harf duyarsız, kendisi hariç", async () => {
  const names = async (q) => (await deniz.get(`/api/users/search?q=${encodeURIComponent(q)}`)).body.data.map((c) => c.user.username);
  assert.deepEqual(await names("AYŞE"), ["ayse"]);
  assert.deepEqual(await names("YILMAZ"), ["ayse"]);
  assert.deepEqual(await names("zeyn"), ["zeynep"]);
  assert.deepEqual(await names("deniz"), []);
});

test("arama: sonuç UserCard biçiminde", async () => {
  const res = await deniz.get("/api/users/search?q=mert");
  assert.deepEqual(res.body.data, [{
    user: { id: 3, name: "Mert Demir", username: "mert", photo_url: null },
    common_hobbies: [MUZIK],
    friendship: { status: "arkadas", request_id: null },
  }]);
});

test("öneriler: ortak hobili, arkadaş olmayan ve isteği olmayan kişiler", async () => {
  const res = await deniz.get("/api/users/suggestions");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data.map((c) => c.user.username), ["elif"]);
  assert.deepEqual(res.body.data[0].common_hobbies, [KITAP]);
});

test("öneriler: ortak hobi sayısı çoktan aza sıralanır", async () => {
  const elif = ctx.client();
  await elif.post("/api/auth/login", { email: "elif@ornek.com", password: DEMO.password });
  const res = await elif.get("/api/users/suggestions");
  const list = res.body.data.map((c) => [c.user.username, c.common_hobbies.length]);
  // Elif: Kitap+Spor. Mert (Spor), Can (Spor), Deniz/Ayşe/Zeynep (Kitap) — hepsi 1; Elif hiçbiriyle bağlantılı değil.
  assert.equal(list.length, 5);
  assert.ok(list.every(([, n]) => n >= 1));
  for (let i = 1; i < list.length; i += 1) assert.ok(list[i - 1][1] >= list[i][1]);
});

test("profil düzenleme: ad, bio, hobiler ve fotoğraf değişir; Me döner", async () => {
  const c = ctx.client();
  await c.post("/api/auth/login", { email: "zeynep@ornek.com", password: DEMO.password });
  const photo = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD";
  const res = await c.patch("/api/users/me", { name: "  Zeynep A.  ", bio: "  Caz ve şiir.  ", hobby_ids: [2], photo_url: photo });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.name, "Zeynep A.");
  assert.equal(res.body.data.bio, "Caz ve şiir.");
  assert.deepEqual(res.body.data.hobbies, [MUZIK]);
  assert.match(res.body.data.photo_url, /^\/uploads\/[a-f0-9]{32}\.jpg$/);
  assert.equal(res.body.data.email, "zeynep@ornek.com");

  const removed = await c.patch("/api/users/me", { photo_url: null });
  assert.equal(removed.body.data.photo_url, null);
  assert.equal(removed.body.data.name, "Zeynep A.");
});

test("profil düzenleme: kullanıcı adı değişir, alınmış ad USERNAME_TAKEN", async () => {
  const c = ctx.client();
  await c.post("/api/auth/login", { email: "can@ornek.com", password: DEMO.password });
  const taken = await c.patch("/api/users/me", { username: "ayse" });
  assert.equal(taken.status, 409);
  assert.equal(taken.body.error.code, "USERNAME_TAKEN");

  const same = await c.patch("/api/users/me", { username: "can" });
  assert.equal(same.status, 200);

  const changed = await c.patch("/api/users/me", { username: "Can_Tekin" });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.data.username, "can_tekin");
  assert.equal((await c.get("/api/users/can_tekin")).status, 200);
});

test("profil düzenleme: geçersiz alanlar VALIDATION ve hiçbir şey değişmez", async () => {
  const c = ctx.client();
  await c.post("/api/auth/login", { email: "mert@ornek.com", password: DEMO.password });
  const res = await c.patch("/api/users/me", {
    name: "Yeni Ad",
    bio: "x".repeat(161),
    photo_url: "javascript:alert(1)",
    hobby_ids: [],
  });
  assert.equal(res.status, 400);
  assert.deepEqual(Object.keys(res.body.error.fields).sort(), ["bio", "hobby_ids", "photo_url"]);
  const me = await c.get("/api/auth/me");
  assert.equal(me.body.data.name, "Mert Demir");
});

test("profil düzenleme: çok büyük fotoğraf reddedilir", async () => {
  const c = ctx.client();
  await c.post("/api/auth/login", { email: "mert@ornek.com", password: DEMO.password });
  const res = await c.patch("/api/users/me", { photo_url: `data:image/jpeg;base64,${"A".repeat(300001)}` });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.fields.photo_url, "Fotoğraf çok büyük. Daha küçük bir görsel seçebilirsin.");
});

test("profil kapağı: varsayılan yaprak; listeden seçilir, başkası da görür; olmayan desen VALIDATION", async () => {
  const c = ctx.client();
  await c.post("/api/auth/login", { email: "elif@ornek.com", password: DEMO.password });
  assert.equal((await c.get("/api/auth/me")).body.data.cover, "yaprak");
  const saved = await c.patch("/api/users/me", { cover: "spor" });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.cover, "spor");
  assert.equal((await deniz.get("/api/users/elif")).body.data.cover, "spor");

  for (const cover of ["olmayan", "", null, ["spor"]]) {
    const res = await c.patch("/api/users/me", { cover });
    assert.equal(res.status, 400, String(cover));
    assert.deepEqual(Object.keys(res.body.error.fields), ["cover"]);
  }
  assert.equal((await c.get("/api/auth/me")).body.data.cover, "spor");
});
