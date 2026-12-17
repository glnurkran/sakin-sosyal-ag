import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "../helpers.js";

// Alan kuralları doğrudan denetlenir (kayıt adresi saatte 10 denemeyle sınırlı olduğu için HTTP üzerinden değil).
let ctx;
let v;
before(async () => {
  ctx = await startTestServer();
  v = await import("../../src/utils/validate.js");
});
after(() => ctx.close());

test("şifre kuralları ve mesajları", () => {
  const who = { username: "kuraltest", email: "kural@ornek.com" };
  const cases = [
    ["", "Şifreni yazmalısın."],
    ["Kisa1", "Şifren en az 8 karakter olmalı."],
    ["BUYUKHARF1", "Şifrende en az bir küçük harf olmalı."],
    ["kucukharf1", "Şifrende en az bir büyük harf olmalı."],
    ["RakamYokBurada", "Şifrende en az bir rakam olmalı."],
    ["Sifrem" + "a".repeat(60) + "1", "Şifren en fazla 64 karakter olabilir."],
    ["Ş1" + "ş".repeat(40), "Şifren en fazla 64 karakter olabilir."], // 64 karakterden kısa ama 72 bayttan uzun
    ["Kuraltest99", "Şifren kullanıcı adını ya da e-postanı içermemeli."],
    ["Benim-KURAL-9", "Şifren kullanıcı adını ya da e-postanı içermemeli."],
    ["Qwerty123", "Bu şifre çok yaygın, kolay tahmin edilir. Başka bir şifre seçebilirsin."],
    ["Sakin1234", "Bu şifre çok yaygın, kolay tahmin edilir. Başka bir şifre seçebilirsin."],
  ];
  for (const [password, message] of cases) assert.equal(v.checkPassword(password, who), message, password);
  for (const ok of ["Çay-Saati7", "Kitap ve Kahve 2", "ĞüzelŞarkı9"]) assert.equal(v.checkPassword(ok, who), null, ok);
});

test("ad kuralları", () => {
  assert.equal(v.checkName(""), "Adını yazmalısın.");
  assert.equal(v.checkName("  "), "Adını yazmalısın.");
  assert.equal(v.checkName("A"), "Adın en az 2 harf olmalı.");
  assert.equal(v.checkName("A".repeat(51)), "Adın en fazla 50 karakter olabilir.");
  for (const bad of ["Ali123", "Ali!", "-Ali", "@ali"]) {
    assert.equal(v.checkName(bad), "Adında yalnızca harf, boşluk ve . ' - kullanabilirsin.", bad);
  }
  for (const ok of ["Ayşe Nur", "O'Neil", "Ali-Can Öztürk", "J. R. R. Tolkien", "İlkay Çağrı"]) assert.equal(v.checkName(ok), null, ok);
});

test("kullanıcı adı kuralları", () => {
  assert.equal(v.checkUsername(""), "Kullanıcı adını yazmalısın.");
  assert.equal(v.checkUsername("şule"), "Kullanıcı adında Türkçe karakter (ç, ğ, ı, ö, ş, ü) kullanamazsın.");
  assert.equal(v.checkUsername("ali.veli"), "Kullanıcı adında yalnızca küçük harf, rakam ve _ kullanabilirsin.");
  assert.equal(v.checkUsername("ali veli"), "Kullanıcı adında yalnızca küçük harf, rakam ve _ kullanabilirsin.");
  assert.equal(v.checkUsername("1ali"), "Kullanıcı adı bir harfle başlamalı.");
  assert.equal(v.checkUsername("_ali"), "Kullanıcı adı bir harfle başlamalı.");
  assert.equal(v.checkUsername("al"), "Kullanıcı adı en az 3 karakter olmalı.");
  assert.equal(v.checkUsername("a".repeat(21)), "Kullanıcı adı en fazla 20 karakter olabilir.");
  for (const ok of ["ali", "ali_veli", "kitapkurdu42"]) assert.equal(v.checkUsername(ok), null, ok);
});

test("e-posta kuralları", () => {
  assert.equal(v.checkEmail(""), "E-posta adresini yazmalısın.");
  const bad = ["ali", "ali@posta", "ali@@posta.com", ".ali@posta.com", "ali.@posta.com", "ali..veli@posta.com",
    "ali@posta.c", "gül@posta.com", "ali veli@posta.com", "ali@-posta.com", `${"a".repeat(250)}@posta.com`];
  for (const email of bad) assert.equal(v.checkEmail(email), "Geçerli bir e-posta adresi yazmalısın.", email);
  for (const ok of ["ali@posta.com", "ayse.nur+sakin@posta.com.tr", "a_b-c@ogrenci.edu.tr"]) assert.equal(v.checkEmail(ok), null, ok);
});
