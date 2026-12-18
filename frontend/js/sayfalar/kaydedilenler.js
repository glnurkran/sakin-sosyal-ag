/*
  Kaydettiklerin ekranı: kaydedilenler.html
  - Kişinin "⋯ → Kaydet" ile ayırdığı gönderiler; son kaydedilen en üstte
  - Liste yalnızca kişinin kendisine görünür; 10'ar gönderi, "Daha fazla yükle"
  - Kaydedilenlerden çıkarılan gönderi listeden kalkar
*/

import { getSaved } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { renderPostCard } from "../ortak/post-card.js";
import { showWriteButton } from "../ortak/write-button.js";

const root = document.getElementById("saved-root");
let page = 1;

init();

function init() {
  renderHeader("profil");
  showWriteButton();
  showSkeleton(root, "posts");
  load({ reset: true });

  // Bu sayfada kaydı kaldırılan kart listeden çıkar
  window.addEventListener("sakin:post-saved", (event) => {
    if (event.detail.is_saved) return;
    const card = root.querySelector(`.post-card[data-post-id="${event.detail.id}"]`);
    (card?.closest("li") ?? card)?.remove();
    if (!root.querySelector(".post-card")) replaceChildren(root, emptyState());
  });
  // Silinen gönderi de listeden çıkar
  window.addEventListener("sakin:post-deleted", () => {
    if (!root.querySelector(".post-card")) replaceChildren(root, emptyState());
  });
}

async function load({ reset }) {
  let result;
  try {
    result = await getSaved(page);
  } catch (err) {
    if (err.status === 401) {
      location.href = "index.html";
      return;
    }
    root.querySelector(".skeleton, .feed-more")?.replaceWith(errorNotice(err.message));
    return;
  }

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
  result.items.forEach((post) => list.append(h("li", {}, renderPostCard(post))));

  if (result.has_more) {
    const more = h("button", { class: "btn", type: "button" }, "Daha fazla yükle");
    more.addEventListener("click", () => {
      more.disabled = true;
      more.textContent = "Yükleniyor…";
      page += 1;
      load({ reset: false });
    });
    root.append(h("div", { class: "feed-more" }, more));
  }
}

function emptyState() {
  return h("div", { class: "empty-state" },
    h("p", { class: "empty-state__title" }, "Henüz bir şey kaydetmedin."),
    h("p", { class: "empty-state__text" }, "Sonra okumak istediğin bir gönderinin ⋯ menüsünden “Kaydet”i seçebilirsin."),
    h("a", { class: "btn", href: "akis.html" }, "Akışa git"),
  );
}

function errorNotice(message) {
  return h("p", { class: "notice notice--error", role: "alert" }, message);
}
