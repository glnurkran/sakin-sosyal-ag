/*
  İstekler / Arkadaşlar ekranı
  - Gelen istekler: Kabul et / Reddet (boşsa "Bekleyen istek yok.")
  - Arkadaş listesi: ada göre A–Z; arkadaşlıktan çıkarma
  Bir istek kabul edilince arkadaş listesi ve menüdeki nokta yenilenir.
*/

import { acceptFriendRequest, getFriendRequests, getFriends, getMe, rejectFriendRequest, removeFriend } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { relativeTime } from "../ortak/format.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { renderUserRow, rowButton } from "../ortak/user-row.js";
import { showWriteButton } from "../ortak/write-button.js";
import { goToLogin } from "../ortak/return-to.js";

const requestsEl = document.getElementById("requests");
const friendsEl = document.getElementById("friends");

init();

function init() {
  renderHeader("arkadaslar");
  showWriteButton();
  showSkeleton(requestsEl, "rows");
  showSkeleton(friendsEl, "rows");
  getMe().catch((err) => { if (err.status === 401) goToLogin(); });
  loadRequests();
  loadFriends();
}

/* Gelen istekler ---------------------------------------------------------------- */

async function loadRequests() {
  let requests;
  try {
    requests = await getFriendRequests();
  } catch (err) {
    replaceChildren(requestsEl, errorNotice(err.message));
    return;
  }

  const title = h("h2", { class: "card__title", id: "requests-title" }, "Gelen istekler");
  if (requests.length === 0) {
    replaceChildren(requestsEl, h("div", { class: "card card--compact" }, title, emptyRequests()));
    return;
  }

  const list = h("ul", { class: "user-list", role: "list" }, requests.map(requestRow));
  replaceChildren(requestsEl, h("div", { class: "card card--compact" }, title, list));
}

function requestRow(request) {
  // İşlem bitince satır kalkar; liste boşaldıysa boş durum yazısı gelir
  const done = (accepted) => async (row) => {
    const list = row.parentElement;
    row.remove();
    if (list && !list.querySelector(".user-row")) list.replaceWith(emptyRequests());
    renderHeader("arkadaslar");
    if (accepted) await loadFriends();
  };

  return renderUserRow(request.user, {
    detail: `${relativeTime(request.created_at)} istek gönderdi`,
    actions: [
      rowButton("Kabul et", "btn btn--small btn--primary", () => acceptFriendRequest(request.id), { busyLabel: "Kabul ediliyor…", onDone: done(true) }),
      rowButton("Reddet", "btn btn--small btn--ghost", () => rejectFriendRequest(request.id), { busyLabel: "Reddediliyor…", onDone: done(false) }),
    ],
  });
}

function emptyRequests() {
  return h("p", { class: "muted list-empty" }, "Bekleyen istek yok.");
}

/* Arkadaş listesi ------------------------------------------------------------------ */

async function loadFriends() {
  let friends;
  try {
    friends = await getFriends();
  } catch (err) {
    replaceChildren(friendsEl, errorNotice(err.message));
    return;
  }

  const title = h("h2", { class: "card__title", id: "friends-title" }, friends.length ? `Arkadaşların (${friends.length})` : "Arkadaşların");

  if (friends.length === 0) {
    replaceChildren(friendsEl,
      h("div", { class: "empty-state" },
        h("p", { class: "empty-state__title" }, "Henüz arkadaşın yok."),
        h("p", { class: "empty-state__text" }, "Hobi sekmelerine göz atıp biriyle tanışabilirsin."),
        h("a", { class: "btn", href: "arama.html" }, "Aynı hobileri seçenleri gör"),
      ),
    );
    return;
  }

  const rows = friends.map((friend) =>
    renderUserRow(friend, {
      actions: [
        rowButton("Çıkar", "btn btn--small btn--ghost", () => removeFriend(friend.id), {
          busyLabel: "Çıkarılıyor…",
          confirm: {
            title: `${friend.name} arkadaş listenden çıkarılsın mı?`,
            message: "Birbirinizin gönderilerine artık yorum yazamazsınız. İstediğin zaman yeniden arkadaşlık isteği gönderebilirsin.",
            confirmLabel: "Çıkar",
            tone: "danger",
          },
          onDone: () => loadFriends(),
        }),
      ],
    }),
  );

  replaceChildren(friendsEl,
    h("div", { class: "card card--compact" },
      title,
      h("ul", { class: "user-list", role: "list" }, rows),
      h("p", { class: "field__hint list-footer" }, "Yeni insanlarla tanışmak için ", h("a", { href: "arama.html" }, "Arama"), " ekranındaki önerilere bakabilirsin."),
    ),
  );
}

function errorNotice(message) {
  return h("p", { class: "notice notice--error", role: "alert" }, message);
}
