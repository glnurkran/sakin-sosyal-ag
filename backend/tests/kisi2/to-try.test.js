import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "../helpers.js";

let ctx;
let c; // yeni kullanıcı: demo tepkileri karışmasın
before(async () => {
  ctx = await startTestServer();
  c = ctx.client();
  const res = await c.post("/api/auth/register", {
    name: "Liste Deneme", username: "liste_deneme", email: "liste@ornek.com", password: "deneme-listesi-1", hobby_ids: [1],
  });
  assert.equal(res.status, 201);
});
after(async () => { await ctx.close(); });

const ids = async () => (await c.get("/api/to-try")).body.data.items.map((p) => p.id);
const react = (id, type) => c.put(`/api/posts/${id}/reaction`, { type });

test("oturumsuz 401; başlangıçta boş", async () => {
  assert.equal((await ctx.client().get("/api/to-try")).status, 401);
  const res = await c.get("/api/to-try");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, { items: [], page: 1, has_more: false });
});

test("yalnızca 'denemek_istiyorum' tepkileri, son eklenen en üstte", async () => {
  await react(1, "denemek_istiyorum");
  await react(3, "onerdim");
  await react(2, "denemek_istiyorum");
  assert.deepEqual(await ids(), [2, 1]);
  assert.equal((await c.get("/api/to-try")).body.data.items[0].my_reaction, "denemek_istiyorum");
});

test("tepki türü değişince ya da geri alınınca listeden çıkar", async () => {
  await react(2, "ilham_aldim");
  assert.deepEqual(await ids(), [1]);
  await c.del("/api/posts/1/reaction");
  assert.deepEqual(await ids(), []);
});

test("liste kişiye özel", async () => {
  await react(1, "denemek_istiyorum");
  const other = ctx.client();
  await other.post("/api/auth/register", {
    name: "Başka Biri", username: "baska_biri", email: "baska@ornek.com", password: "deneme-listesi-2", hobby_ids: [1],
  });
  assert.deepEqual((await other.get("/api/to-try")).body.data.items, []);
});
