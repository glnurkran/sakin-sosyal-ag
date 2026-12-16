import { test } from "node:test";
import assert from "node:assert/strict";
import { containsBadWord } from "../../src/utils/badwords.js";

test("temiz metin geçer", () => {
  assert.equal(containsBadWord("Bugün güzel bir kitap okudum."), false);
  assert.equal(containsBadWord(""), false);
});

test("büyük harf ve Türkçe harf varyasyonları yakalanır", () => {
  assert.equal(containsBadWord("Bu çok APTAL bir fikir"), true);
  assert.equal(containsBadWord("GERİZEKALI"), true);
  assert.equal(containsBadWord("Gerizekalı"), true);
});

test("noktalamaya bitişik ve ek almış kelime yakalanır", () => {
  assert.equal(containsBadWord("salak!"), true);
  assert.equal(containsBadWord("(aptal)"), true);
  assert.equal(containsBadWord("Aptalsın sen"), true);
});

test("başka bir kelimenin ortasında geçen parça yanlış alarm vermez", () => {
  assert.equal(containsBadWord("Kapaptal adlı bir kasaba"), false);
  assert.equal(containsBadWord("hasalak"), false);
});
