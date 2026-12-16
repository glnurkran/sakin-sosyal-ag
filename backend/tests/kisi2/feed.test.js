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

const isNewestFirst = (items) => items.every((p, i) => i === 0
  || items[i - 1].created_at > p.created_at
  || (items[i - 1].created_at === p.created_at && items[i - 1].id > p.id));

test("oturumsuz akış 401; bilinmeyen /api adresi yine 404", async () => {
  const c = ctx.client();
  assert.equal((await c.get("/api/feed/friends")).status, 401);
  assert.equal((await c.get("/api/feed/hobby/kitap")).status, 401);
  assert.equal((await c.get("/api/users/deniz/posts")).status, 401);
  assert.equal((await c.get("/api/boyle-bir-adres-yok")).status, 404);
});

test("arkadaşlar akışı: yalnızca arkadaşların gönderileri, kendi gönderilerim hariç, yeniden eskiye", async () => {
  const res = await deniz.get("/api/feed/friends");
  assert.equal(res.status, 200);
  const { items, page, has_more } = res.body.data;
  assert.equal(page, 1);
  assert.equal(items.length, 10);
  assert.equal(has_more, true); // Ayşe 6 + Mert 6 = 12 gönderi
  assert.ok(items.every((p) => [2, 3].includes(p.author.id)));
  assert.ok(isNewestFirst(items));

  const second = (await deniz.get("/api/feed/friends?page=2")).body.data;
  assert.equal(second.page, 2);
  assert.equal(second.items.length, 2);
  assert.equal(second.has_more, false);
  const ids = new Set([...items, ...second.items].map((p) => p.id));
  assert.equal(ids.size, 12);
});

test("hobi akışı: o hobideki herkes (benimkiler dahil), sayılar yalnızca bende", async () => {
  const res = await deniz.get("/api/feed/hobby/kitap");
  assert.equal(res.status, 200);
  const { items, has_more } = res.body.data;
  assert.ok(items.every((p) => p.hobby.slug === "kitap"));
  assert.ok(items.some((p) => p.is_mine));
  assert.ok(items.some((p) => p.author.username === "elif"));
  assert.ok(isNewestFirst(items));
  for (const p of items) assert.equal(p.reaction_counts === null, !p.is_mine);
  assert.equal(typeof has_more, "boolean");
});

test("hobi akışı: bilinmeyen hobi 404; geçersiz sayfa 1 sayılır", async () => {
  assert.equal((await deniz.get("/api/feed/hobby/resim")).status, 404);
  assert.equal((await deniz.get("/api/feed/hobby/spor?page=abc")).body.data.page, 1);
  const empty = (await deniz.get("/api/feed/hobby/spor?page=99")).body.data;
  assert.deepEqual(empty, { items: [], page: 99, has_more: false });
});

test("profil gönderileri: kişinin tüm gönderileri; olmayan kişi 404", async () => {
  const res = await deniz.get("/api/users/elif/posts");
  assert.equal(res.status, 200);
  assert.equal(res.body.data.items.length, 4);
  assert.ok(res.body.data.items.every((p) => p.author.username === "elif" && !p.can_comment));
  assert.equal((await deniz.get("/api/users/yok/posts")).status, 404);

  const mine = (await deniz.get("/api/users/deniz/posts")).body.data.items;
  assert.equal(mine.length, 2);
  assert.ok(mine.every((p) => p.is_mine && p.reaction_counts));
});
