import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "../helpers.js";

// Alan kuralları doğrudan denetlenir (kayıt adresi saatte 10 denemeyle sınırlı olduğu için HTTP üzerinden değil).
let ctx;
let v;
let front;
before(async () => {
  ctx = await startTestServer();
  v = await import("../../src/utils/validate.js");
  front = await import("../../../frontend/js/ortak/validators.js");
});
after(() => ctx.close());

test("şifre kuralları ve mesajları", () => {
  const cases = [
    ["", "Şifreni yazmalısın."],
    ["Kisa1", "Şifren en az 8 karakter olmalı."],
    ["Sifrem" + "a".repeat(60) + "1", "Şifren en fazla 64 karakter olabilir."],
    ["Ş1" + "ş".repeat(40), "Şifren biraz uzun oldu (Türkçe harfler daha çok yer tutar). Kısaltabilirsin."], // 64 karakterden kısa ama 72 bayttan uzun
    ...["12345678", "87654321", "00000000", "12121212", "abcdefgh", "password", "Qwerty123", "Sakin1234", "galatasaray1905", "Şifre2024!", "1q2w3e4r"]
      .map((p) => [p, "Bu şifre çok yaygın, kolay tahmin edilir. Başka bir şifre seçebilirsin."]),
  ];
  // Büyük harf ve rakam zorunlu değil; boşluk ve her tür karakter serbest
  const valid = ["kucukharfli", "BUYUKHARFLI", "mavi bisiklet yağmur", "Çay-Saati7", "ĞüzelŞarkı9", "sakinbirakşam", "istanbulda yağmur", "27051998"];
  for (const check of [v.checkPassword, front.checkPassword]) { // ön yüz ve sunucu aynı sonucu vermeli
    for (const [password, message] of cases) assert.equal(check(password), message, password);
    for (const ok of valid) assert.equal(check(ok), null, ok);
  }
});

test("şifre gücü göstergesi (ön yüz)", () => {
  const level = (p) => front.passwordStrength(p).level;
  assert.equal(level(""), 0);
  for (const weak of ["kisa", "12345678", "Qwerty123", "27051998"]) assert.equal(level(weak), 1, weak);
  for (const mid of ["kucukharfli", "bisiklet"]) assert.equal(level(mid), 2, mid);
  for (const strong of ["mavi bisiklet yağmur", "Çay-Saati7"]) assert.equal(level(strong), 3, strong);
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
