/*
  Profil ekranı
  profil.html           → kendi profilim (Profili düzenle, Çıkış yap)
  profil.html?u=ayse    → başkasının profili (arkadaşlık durumuna göre buton)
  Takipçi sayısı yok; yalnızca küçük bir "12 arkadaş" bilgisi.
  Kendi profilim açılınca "yeni yorum" noktası görülmüş sayılır.
*/

import {
  acceptFriendRequest,
  cancelFriendRequest,
  getMe,
  getProfile,
  getUserPosts,
  logout,
  markNotificationsSeen,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "../api.js";
import { renderAvatar } from "../ortak/avatar.js";
import { confirmDialog } from "../ortak/dialog.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { renderPostCard } from "../ortak/post-card.js";

const profileRoot = document.getElementById("profile-root");
const postsRoot = document.getElementById("posts-root");

const requestedUsername = new URLSearchParams(location.search).get("u");
let page = 1;

init();

async function init() {
  let me;
  try {
    me = await getMe();
  } catch (err) {
    if (err.status === 401) location.href = "index.html";
    else replaceChildren(profileRoot, errorNotice(err.message));
    return;
  }

  const username = requestedUsername ?? me.username;
  const isMine = username.toLocaleLowerCase("tr-TR") === me.username;

  // Kendi profilime gelince yeni yorum noktası söner; menü bundan sonra çizilir
  if (isMine) await markNotificationsSeen().catch(() => {});
  renderHeader(isMine ? "profil" : null);

  await loadProfile(username);
}

async function loadProfile(username) {
  let profile;
  try {
    profile = await getProfile(username);
  } catch (err) {
    replaceChildren(profileRoot, err.status === 404 ? notFound() : errorNotice(err.message));
    return;
  }

  document.title = `${profile.name} · Sakin Sosyal Ağ`;
  renderProfile(profile);
  // Arkadaşlık değişince gönderilerdeki yorum izni de değişir; liste baştan okunur
  loadPosts(profile, { reset: true });
}

/* Profil kartı ---------------------------------------------------------------- */

function renderProfile(profile) {
  const isMine = profile.friendship.status === "kendisi";

  const hobbies = h("ul", { class: "chip-list", role: "list", "aria-label": "Hobileri" },
    profile.hobbies.map((hobby) => h("li", {}, h("span", { class: "hobby-chip" }, hobby.name))),
  );

  const meta = [`${profile.friend_count} arkadaş`];
  if (!isMine && profile.common_hobbies.length) {
    meta.push(`Ortak hobi: ${profile.common_hobbies.map((hb) => hb.name).join(", ")}`);
  }

  const card = h("section", { class: "card profile profile--with-cover", "aria-labelledby": "profile-name" },
    h("div", { class: "profile__cover", "aria-hidden": "true" }),
    h("div", { class: "profile__top" },
      renderAvatar(profile, { large: true }),
      h("div", { class: "profile__identity" },
        h("h1", { class: "profile__name", id: "profile-name" }, profile.name),
        h("p", { class: "profile__username" }, `@${profile.username}`),
        h("p", { class: "profile__meta" }, meta.join(" · ")),
      ),
    ),
    profile.bio ? h("p", { class: "profile__bio" }, profile.bio) : null,
    hobbies,
    h("div", { class: "profile__actions" }, actionsFor(profile)),
  );

  replaceChildren(profileRoot, card);
}

function actionsFor(profile) {
  const { status, request_id: requestId } = profile.friendship;
  const message = h("p", { class: "field__error", role: "alert" });

  // Bir işlem bittiğinde profil yeniden okunur; buton ve arkadaş sayısı güncellenir.
  // confirm verilmişse önce onay penceresi açılır; vazgeçilirse hiçbir şey yapılmaz.
  const run = (button, action, busyLabel, confirm) => async () => {
    if (confirm && !(await confirmDialog(confirm))) return;
    const buttons = button.parentElement.querySelectorAll("button");
    buttons.forEach((b) => { b.disabled = true; });
    const original = button.textContent;
    button.textContent = busyLabel;
    try {
      await action();
      await loadProfile(profile.username);
    } catch (err) {
      buttons.forEach((b) => { b.disabled = false; });
      button.textContent = original;
      message.textContent = err.message;
    }
  };

  const button = (label, className, onClick, busyLabel, confirm) => {
    const el = h("button", { class: className, type: "button" }, label);
    el.addEventListener("click", run(el, onClick, busyLabel, confirm));
    return el;
  };

  switch (status) {
    case "kendisi": {
      const out = h("button", { class: "btn btn--ghost", type: "button" }, "Çıkış yap");
      out.addEventListener("click", async () => {
        out.disabled = true;
        await logout().catch(() => {});
        location.href = "index.html";
      });
      return [h("a", { class: "btn", href: "profil-duzenle.html" }, "Profili düzenle"), out];
    }
    case "yok":
      return [button("Arkadaşlık isteği gönder", "btn btn--primary", () => sendFriendRequest(profile.id), "Gönderiliyor…"), message];
    case "istek_gonderildi":
      return requestId
        ? [h("span", { class: "profile__status" }, "İstek gönderildi"),
           button("İsteği geri çek", "btn btn--ghost", () => cancelFriendRequest(requestId), "Geri çekiliyor…"), message]
        : [h("span", { class: "profile__status" }, "İstek gönderildi")];
    case "istek_geldi":
      return [
        h("span", { class: "profile__status" }, "Sana arkadaşlık isteği gönderdi"),
        button("Kabul et", "btn btn--primary", () => acceptFriendRequest(requestId), "Kabul ediliyor…"),
        button("Reddet", "btn btn--ghost", () => rejectFriendRequest(requestId), "Reddediliyor…"),
        message,
      ];
    case "arkadas":
      return [
        h("span", { class: "profile__status profile__status--friend" }, "Arkadaşsınız"),
        button("Arkadaşlıktan çıkar", "btn btn--ghost", () => removeFriend(profile.id), "Çıkarılıyor…", {
          title: `${profile.name} arkadaş listenden çıkarılsın mı?`,
          message: "Birbirinizin gönderilerine artık yorum yazamazsınız. İstediğin zaman yeniden arkadaşlık isteği gönderebilirsin.",
          confirmLabel: "Çıkar",
          tone: "danger",
        }),
        message,
      ];
    default:
      return [];
  }
}

/* Gönderiler ------------------------------------------------------------------- */

async function loadPosts(profile, { reset }) {
  const isMine = profile.friendship.status === "kendisi";

  if (reset) {
    page = 1;
    replaceChildren(postsRoot,
      h("h2", { id: "posts-title" }, isMine ? "Gönderilerin" : "Gönderileri"),
      h("p", { class: "muted" }, "Yükleniyor…"),
    );
  }

  let result;
  try {
    result = await getUserPosts(profile.username, page);
  } catch (err) {
    postsRoot.querySelector(".muted, .feed-more")?.replaceWith(errorNotice(err.message));
    return;
  }

  postsRoot.querySelector(".muted")?.remove();
  postsRoot.querySelector(".feed-more")?.remove();

  if (reset && result.items.length === 0) {
    postsRoot.append(isMine
      ? h("div", { class: "empty-state" },
          h("p", { class: "empty-state__title" }, "Henüz gönderin yok."),
          h("p", { class: "empty-state__text" }, "İlk paylaşımın için acele etme; hazır olduğunda buradasın."),
          h("a", { class: "btn", href: "gonderi-yaz.html" }, "Gönderi paylaş"))
      : h("div", { class: "empty-state" }, h("p", { class: "empty-state__title" }, "Henüz gönderi yok.")));
    return;
  }

  let list = postsRoot.querySelector(".post-list");
  if (!list) {
    list = h("ul", { class: "post-list", role: "list" });
    postsRoot.append(list);
  }
  result.items.forEach((post) => list.append(h("li", {}, renderPostCard(post))));

  if (result.has_more) {
    const more = h("button", { class: "btn", type: "button" }, "Daha fazla yükle");
    more.addEventListener("click", () => {
      more.disabled = true;
      more.textContent = "Yükleniyor…";
      page += 1;
      loadPosts(profile, { reset: false });
    });
    postsRoot.append(h("div", { class: "feed-more" }, more));
  }
}

/* Durumlar --------------------------------------------------------------------- */

function notFound() {
  return h("div", { class: "empty-state" },
    h("p", { class: "empty-state__title" }, "Bu kullanıcı bulunamadı."),
    h("p", { class: "empty-state__text" }, "Kullanıcı adı değişmiş olabilir. Arama ekranından bulmayı deneyebilirsin."),
    h("a", { class: "btn", href: "arama.html" }, "Aramaya git"),
  );
}

function errorNotice(message) {
  return h("p", { class: "notice notice--error", role: "alert" }, message);
}
