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

const statusOf = async (client, username) => (await client.get(`/api/users/${username}`)).body.data.friendship;

test("arkadaş listesi ada göre A–Z, UserSummary biçiminde", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/friends");
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.data, [
    { id: 2, name: "Ayşe Yılmaz", username: "ayse", photo_url: null },
    { id: 3, name: "Mert Demir", username: "mert", photo_url: null },
  ]);
});

test("gelen istekler: yalnızca bekleyen ve bana gelen", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.get("/api/friends/requests");
  assert.equal(res.status, 200);
  assert.equal(res.body.data.length, 1);
  const [request] = res.body.data;
  assert.equal(request.id, 4);
  assert.deepEqual(request.user, { id: 4, name: "Can Tekin", username: "can", photo_url: null });
  assert.match(request.created_at, /Z$/);
});

test("kendine istek SELF_REQUEST, olmayan kişi NOT_FOUND", async () => {
  const deniz = await as(DEMO.email);
  const self = await deniz.post("/api/friends/requests", { receiver_id: 1 });
  assert.equal(self.status, 422);
  assert.equal(self.body.error.code, "SELF_REQUEST");
  const missing = await deniz.post("/api/friends/requests", { receiver_id: 999 });
  assert.equal(missing.status, 404);
  const invalid = await deniz.post("/api/friends/requests", {});
  assert.equal(invalid.status, 404);
});

test("zaten arkadaş ya da bekleyen istek varken ALREADY_EXISTS", async () => {
  const deniz = await as(DEMO.email);
  const friend = await deniz.post("/api/friends/requests", { receiver_id: 2 });
  assert.equal(friend.status, 409);
  assert.equal(friend.body.error.code, "ALREADY_EXISTS");
  const pending = await deniz.post("/api/friends/requests", { receiver_id: 5 });
  assert.equal(pending.status, 409);
});

test("istek gönder → karşı taraf görür → kabul → iki taraf da arkadaş", async () => {
  const deniz = await as(DEMO.email);
  const elif = await as("elif@ornek.com");

  const sent = await deniz.post("/api/friends/requests", { receiver_id: 6 });
  assert.equal(sent.status, 201);
  const requestId = sent.body.data.id;
  assert.ok(Number.isInteger(requestId));
  assert.deepEqual(await statusOf(deniz, "elif"), { status: "istek_gonderildi", request_id: requestId });
  assert.deepEqual(await statusOf(elif, "deniz"), { status: "istek_geldi", request_id: requestId });

  // Gönderen kendi isteğini kabul edemez
  const wrong = await deniz.post(`/api/friends/requests/${requestId}/accept`);
  assert.equal(wrong.status, 403);
  assert.equal(wrong.body.error.code, "FORBIDDEN");

  const accepted = await elif.post(`/api/friends/requests/${requestId}/accept`);
  assert.equal(accepted.status, 204);
  assert.deepEqual(await statusOf(deniz, "elif"), { status: "arkadas", request_id: null });
  assert.equal((await elif.get("/api/users/elif")).body.data.friend_count, 1);

  // Kabul edilmiş istek tekrar yanıtlanamaz
  const again = await elif.post(`/api/friends/requests/${requestId}/accept`);
  assert.equal(again.status, 404);

  // Arkadaşlıktan çıkma: kayıt silinir, ikinci kez 404
  const removed = await elif.del("/api/friends/1");
  assert.equal(removed.status, 204);
  assert.deepEqual(await statusOf(deniz, "elif"), { status: "yok", request_id: null });
  assert.equal((await elif.del("/api/friends/1")).status, 404);
});

test("geri çekme: yalnızca gönderen, yalnızca bekleyen istek", async () => {
  const deniz = await as(DEMO.email);
  const zeynep = await as("zeynep@ornek.com");
  const notMine = await zeynep.del("/api/friends/requests/5");
  assert.equal(notMine.status, 403);
  const cancelled = await deniz.del("/api/friends/requests/5");
  assert.equal(cancelled.status, 204);
  assert.deepEqual(await statusOf(deniz, "zeynep"), { status: "yok", request_id: null });
  assert.equal((await deniz.del("/api/friends/requests/5")).status, 404);
});

test("karşılıklı istek: bana istek atmış kişiye istek atarsam kabul sayılır", async () => {
  const deniz = await as(DEMO.email);
  const res = await deniz.post("/api/friends/requests", { receiver_id: 4 });
  assert.equal(res.status, 201);
  assert.equal(res.body.data.id, 4);
  assert.deepEqual(await statusOf(deniz, "can"), { status: "arkadas", request_id: null });
  assert.equal(ctx.db.prepare("SELECT COUNT(*) AS c FROM friendships WHERE (sender_id = 1 AND receiver_id = 4) OR (sender_id = 4 AND receiver_id = 1)").get().c, 1);
});

test("red: gönderen tekrar istek atamaz; reddeden isterse kendisi istek atabilir", async () => {
  const mert = await as("mert@ornek.com");
  const zeynep = await as("zeynep@ornek.com");

  const sent = await mert.post("/api/friends/requests", { receiver_id: 5 });
  assert.equal(sent.status, 201);
  const rejected = await zeynep.post(`/api/friends/requests/${sent.body.data.id}/reject`);
  assert.equal(rejected.status, 204);

  // Reddedilen kişi için durum "istek gönderildi" görünür ama geri çekilemez
  assert.deepEqual(await statusOf(mert, "zeynep"), { status: "istek_gonderildi", request_id: null });
  assert.deepEqual(await statusOf(zeynep, "mert"), { status: "yok", request_id: null });
  // Reddedilen istek gelen istekler listesinde görünmez
  assert.equal((await zeynep.get("/api/friends/requests")).body.data.some((r) => r.user.username === "mert"), false);

  const retry = await mert.post("/api/friends/requests", { receiver_id: 5 });
  assert.equal(retry.status, 409);
  assert.equal(retry.body.error.code, "ALREADY_EXISTS");

  const reverse = await zeynep.post("/api/friends/requests", { receiver_id: 3 });
  assert.equal(reverse.status, 201);
  assert.deepEqual(await statusOf(mert, "zeynep"), { status: "istek_geldi", request_id: reverse.body.data.id });
});

test("öneriler istek gönderilen kişiyi artık göstermez", async () => {
  const ayse = await as("ayse@ornek.com");
  const before = (await ayse.get("/api/users/suggestions")).body.data.map((c) => c.user.id);
  assert.ok(before.length > 0);
  const target = before[0];
  await ayse.post("/api/friends/requests", { receiver_id: target });
  const afterList = (await ayse.get("/api/users/suggestions")).body.data.map((c) => c.user.id);
  assert.equal(afterList.includes(target), false);
});
