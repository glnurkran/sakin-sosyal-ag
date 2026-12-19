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

test("hobisini bırakan kişi eski gönderisini aynı hobide düzeltebilir, yenisini o hobide paylaşamaz", async () => {
  // Gönderi 2 Müzik (2) hobisinde; Deniz Müzik'i bırakıyor
  assert.equal((await deniz.patch("/api/users/me", { hobby_ids: [1] })).status, 200);

  const edited = await deniz.patch("/api/posts/2", { content: "Düzeltilmiş metin", hobby_id: 2 });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.data.hobby.id, 2);
  assert.equal(edited.body.data.content, "Düzeltilmiş metin");

  // Kendi hobisi olmayan başka bir hobiye taşıyamaz, bıraktığı hobide yeni gönderi yazamaz
  assert.equal((await deniz.patch("/api/posts/2", { hobby_id: 3 })).status, 400);
  assert.equal((await deniz.post("/api/posts", { hobby_id: 2, content: "Yeni" })).status, 400);

  // Kendi hobisine taşıyabilir; taşıdıktan sonra geri dönemez
  assert.equal((await deniz.patch("/api/posts/2", { hobby_id: 1 })).status, 200);
  assert.equal((await deniz.patch("/api/posts/2", { hobby_id: 2 })).status, 400);
});
