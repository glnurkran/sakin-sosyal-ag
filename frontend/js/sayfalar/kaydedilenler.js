/*
  Listelerin ekranı: iki sekme, ikisini de yalnızca kişinin kendisi görür
  - kaydedilenler.html               → "⋯ → Kaydet" ile ayrılan gönderiler
  - kaydedilenler.html?liste=denemek → "Denemek istiyorum" denen gönderiler
  Son eklenen en üstte; 10'ar gönderi, "Daha fazla yükle".
  Kaydı kaldırılan ya da tepkisi değişen gönderi listeden kalkar.
*/

import { getSaved, getToTry } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { icon } from "../ortak/icons.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { renderPostCard } from "../ortak/post-card.js";
import { showWriteButton } from "../ortak/write-button.js";
import { goToLogin } from "../ortak/return-to.js";

const LISTS = [
  {
    key: "kaydettiklerin",
    label: "Kaydettiklerin",
    icon: "save",
    fetch: getSaved,
    note: "Sonra okumak için ayırdığın gönderiler. Bu listeyi yalnızca sen görürsün.",
    emptyTitle: "Henüz bir şey kaydetmedin.",
    emptyText: "Sonra okumak istediğin bir gönderinin ⋯ menüsünden “Kaydet”i seçebilirsin.",
  },
  {
    key: "denemek",
    label: "Denemek istediklerin",
    icon: "bookmark",
    fetch: getToTry,
    note: "“Denemek istiyorum” dediğin gönderiler. Denediğinde tepkiye yeniden basarsan listeden çıkar.",
    emptyTitle: "Denemek istediğin bir şey yok.",
    emptyText: "İlgini çeken bir kitaba, şarkıya ya da filme “Denemek istiyorum” dersen burada birikir.",
  },
];

const root = document.getElementById("saved-root");
const tabsEl = document.getElementById("list-tabs");
const noteEl = document.getElementById("list-note");

let active = LISTS.find((list) => list.key === new URLSearchParams(location.search).get("liste")) ?? LISTS[0];
let page = 1;
let removedSinceLoad = false; // kart çıkınca sayfalar kayar; sonraki yüklemede aynı sayfa yeniden istenir
let loadToken = 0; // sekme hızlı değişirse eski isteğin sonucu yok sayılır

init();

function init() {
  renderHeader("profil");
  showWriteButton();
  openList();

  window.addEventListener("sakin:post-saved", (event) => {
    if (active.key === "kaydettiklerin" && !event.detail.is_saved) removeCard(event.detail.id);
  });
  window.addEventListener("sakin:post-deleted", () => {
    removedSinceLoad = true;
    showEmptyIfNeeded();
  });
}

function openList() {
  renderTabs();
  noteEl.textContent = active.note;
  page = 1;
  removedSinceLoad = false;
  showSkeleton(root, "posts");
  load({ reset: true });
}

/* Sekmeler ----------------------------------------------------------------- */

function renderTabs() {
  replaceChildren(tabsEl, LISTS.map((list) =>
    h("button", {
      class: "tab",
      type: "button",
      role: "tab",
      id: `tab-${list.key}`,
      "aria-selected": list === active ? "true" : "false",
      "aria-controls": "saved-root",
      tabindex: list === active ? "0" : "-1",
      onClick: () => selectList(list),
      onKeydown: (event) => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        selectList(LISTS.find((other) => other !== active)); // iki sekme var: ok tuşu diğerine geçer
      },
    }, icon(list.icon, { size: 24 }), list.label),
  ));
  root.setAttribute("aria-labelledby", `tab-${active.key}`);
}

function selectList(list) {
  if (list === active) return;
  active = list;
  const url = new URL(location.href);
  if (list === LISTS[0]) url.searchParams.delete("liste");
  else url.searchParams.set("liste", list.key);
  history.replaceState(null, "", url);
  openList();
  document.getElementById(`tab-${list.key}`).focus();
}

/* Liste -------------------------------------------------------------------- */

async function load({ reset }) {
  const token = reset ? ++loadToken : loadToken;
  let result;
  try {
    result = await active.fetch(page);
  } catch (err) {
    if (token !== loadToken) return;
    if (err.status === 401) {
      goToLogin();
      return;
    }
    root.querySelector(".skeleton, .feed-more")?.replaceWith(errorNotice(err.message));
    return;
  }
  if (token !== loadToken) return;

  root.querySelector(".skeleton")?.remove();
  root.querySelector(".feed-more")?.remove();

  if (reset && result.items.length === 0) {
    replaceChildren(root, emptyState());
    return;
  }

  let list = root.querySelector(".post-list");
  if (!list) {
    list = h("ul", { class: "post-list", role: "list" });
    root.append(list);
  }
  result.items
    .filter((post) => !findCard(post.id)) // yeniden istenen sayfadaki gönderiler iki kez çıkmasın
    .forEach((post) => list.append(h("li", {}, renderPostCard(post, { onReactionChange: () => onReactionChange(post) }))));

  if (result.has_more) {
    const more = h("button", { class: "btn", type: "button" }, "Daha fazla yükle");
    more.addEventListener("click", () => {
      more.disabled = true;
      more.textContent = "Yükleniyor…";
      if (!removedSinceLoad) page += 1;
      removedSinceLoad = false;
      load({ reset: false });
    });
    root.append(h("div", { class: "feed-more" }, more));
  }
}

function onReactionChange(post) {
  if (active.key === "denemek" && post.my_reaction !== "denemek_istiyorum") removeCard(post.id);
}

const findCard = (id) => root.querySelector(`.post-card[data-post-id="${id}"]`);

function removeCard(id) {
  const card = findCard(id);
  (card?.closest("li") ?? card)?.remove();
  removedSinceLoad = true;
  showEmptyIfNeeded();
}

function showEmptyIfNeeded() {
  // Daha yüklenecek gönderi varsa "boş" denmez
  if (!root.querySelector(".post-card") && !root.querySelector(".feed-more")) replaceChildren(root, emptyState());
}

function emptyState() {
  return h("div", { class: "empty-state" },
    h("p", { class: "empty-state__title" }, active.emptyTitle),
    h("p", { class: "empty-state__text" }, active.emptyText),
    h("a", { class: "btn", href: "akis.html" }, "Akışa git"),
  );
}

function errorNotice(message) {
  return h("p", { class: "notice notice--error", role: "alert" }, message);
}
