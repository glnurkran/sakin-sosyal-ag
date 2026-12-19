import { test } from "node:test";
import assert from "node:assert/strict";
import { readTarget } from "../../../frontend/js/ortak/return-to.js";

const target = (value) => readTarget(`?donus=${encodeURIComponent(value)}`);

test("girişten sonra yalnızca uygulamanın kendi sayfalarına dönülür", () => {
  assert.equal(target("gonderi.html?id=42"), "gonderi.html?id=42");
  assert.equal(target("gonderi.html?id=42#comment-7"), "gonderi.html?id=42#comment-7");
  assert.equal(target("profil-duzenle.html"), "profil-duzenle.html");
});

test("başka site, betik adresi, giriş sayfasının kendisi ve boş değer kabul edilmez", () => {
  for (const bad of ["https://kotu.example/akis.html", "//kotu.example/akis.html", "/\\kotu.example", "javascript:alert(1)",
    "kotu.example/akis.html", "akis.html.kotu.example", "../akis.html", "index.html?donus=akis.html", ""]) {
    assert.equal(target(bad), null, bad);
  }
  assert.equal(readTarget(""), null);
});
