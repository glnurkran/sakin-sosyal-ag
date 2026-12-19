/*
  Arama ekranı
  - Ad veya kullanıcı adıyla arama (en az 2 harf); sonuçta ortak hobi ve arkadaşlık butonu
  - "Seninle aynı hobileri seçenler": ortak hobisi olan en fazla 5 kişi
  Aranan kelime adres çubuğunda tutulur: arama.html?q=ayse
*/

import { getMe, getSuggestions, searchUsers } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { renderUserCard } from "../ortak/user-row.js";
import { showWriteButton } from "../ortak/write-button.js";
import { goToLogin } from "../ortak/return-to.js";

const MIN_LENGTH = 2;
const DEBOUNCE_MS = 300;

const form = document.getElementById("search-form");
const input = document.getElementById("search-input");
const resultsEl = document.getElementById("results");
const suggestionsEl = document.getElementById("suggestions");

let timer = null;
let searchToken = 0;

init();

function init() {
  renderHeader("arama");
  showWriteButton();
  showSkeleton(suggestionsEl, "rows");
  // Oturum denetimi ve öneriler aynı anda istenir; sayfa beklemeden kurulur
  getMe().catch((err) => {
    if (err.status === 401) goToLogin();
    else replaceChildren(resultsEl, errorNotice(err.message));
  });

  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => runSearch(input.value), DEBOUNCE_MS);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearTimeout(timer);
    runSearch(input.value);
  });

  const initial = new URLSearchParams(location.search).get("q") ?? "";
  input.value = initial;
  if (initial) runSearch(initial);
  loadSuggestions();
  input.focus();
}

async function runSearch(raw) {
  const text = raw.trim();
  const token = ++searchToken;

  const url = new URL(location.href);
  if (text) url.searchParams.set("q", text);
  else url.searchParams.delete("q");
  history.replaceState(null, "", url);

  if (text.length === 0) {
    replaceChildren(resultsEl);
    return;
  }
  if (text.length < MIN_LENGTH) {
    replaceChildren(resultsEl, h("p", { class: "field__hint" }, "Aramak için en az 2 harf yaz."));
    return;
  }

  replaceChildren(resultsEl, h("p", { class: "muted" }, "Aranıyor…"));
  let results;
  try {
    results = await searchUsers(text);
  } catch (err) {
    if (token === searchToken) replaceChildren(resultsEl, errorNotice(err.message));
    return;
  }
  if (token !== searchToken) return; // daha yeni bir arama başladı

  if (results.length === 0) {
    replaceChildren(resultsEl,
      h("div", { class: "empty-state" },
        h("p", { class: "empty-state__title" }, "Sonuç bulunamadı."),
        h("p", { class: "empty-state__text" }, "Yazımı kontrol edebilir ya da aşağıdaki önerilere göz atabilirsin."),
      ),
    );
    return;
  }

  replaceChildren(resultsEl,
    h("div", { class: "card card--compact" },
      h("h2", { class: "card__title" }, `${results.length} kişi bulundu`),
      h("ul", { class: "user-list", role: "list" }, results.map(renderUserCard)),
    ),
  );
}

async function loadSuggestions() {
  let suggestions;
  try {
    suggestions = await getSuggestions();
  } catch {
    replaceChildren(suggestionsEl); // öneriler gelmezse arama yine çalışır
    return;
  }

  const title = h("h2", { class: "card__title", id: "suggestions-title" }, "Seninle aynı hobileri seçenler");
  const note = h("p", { class: "field__hint" }, "Yalnızca ortak hobiye göre listelenir; başka bir sıralama yok.");

  replaceChildren(suggestionsEl,
    h("div", { class: "card card--compact" },
      title,
      suggestions.length
        ? h("ul", { class: "user-list", role: "list" }, suggestions.map(renderUserCard))
        : h("p", { class: "muted" }, "Şu an önerebileceğimiz biri yok. Hobi sekmelerinde yeni insanlarla karşılaşabilirsin."),
      suggestions.length ? note : null,
    ),
  );
}

function errorNotice(message) {
  return h("p", { class: "notice notice--error", role: "alert" }, message);
}
