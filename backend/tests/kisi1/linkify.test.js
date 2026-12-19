import { test } from "node:test";
import assert from "node:assert/strict";
import { hasSpotifyLink, shortUrl, splitLinks } from "../../../frontend/js/ortak/linkify.js";

test("metindeki bağlantılar ayrılır; sondaki noktalama bağlantıya girmez", () => {
  assert.deepEqual(splitLinks("Bak: https://ornek.com/a?b=1, sonra (http://diger.org)."), [
    { text: "Bak: " }, { url: "https://ornek.com/a?b=1" }, { text: ", sonra (" }, { url: "http://diger.org" }, { text: ")." },
  ]);
  assert.deepEqual(splitLinks("bağlantı yok"), [{ text: "bağlantı yok" }]);
});

test("yalnızca http ve https bağlantı olur", () => {
  for (const text of ["javascript:alert(1)", "data:text/html,x", "ftp://ornek.com", "https://"]) {
    assert.ok(splitLinks(text).every((part) => !part.url), text);
  }
});

test("uzun adres kısa görünür; Spotify bağlantısı tanınır", () => {
  assert.equal(shortUrl("https://www.ornek.com/"), "ornek.com");
  assert.equal(shortUrl("https://ornek.com/cok/uzun/bir/adres/daha/da/uzun/olsun"), "ornek.com/cok/uzun/bir/adr…");
  assert.equal(hasSpotifyLink("dinle https://open.spotify.com/intl-tr/track/4uLU6hMCjMI75M1A2tKUQC?si=1"), true);
  assert.equal(hasSpotifyLink("https://open.spotify.com/"), false);
});
