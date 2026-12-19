/*
  Profil ekranı
  profil.html           → kendi profilim (Profili düzenle; "⋯" menüsünde Çıkış yap)
  profil.html?u=ayse    → başkasının profili (arkadaşlık durumuna göre sağ üstte düğme)
  Takipçi sayısı yok; yalnızca küçük bir "12 arkadaş" bilgisi.
  Kendi profilim açılınca "yeni yorum" noktası görülmüş sayılır.
*/

import {
  acceptFriendRequest,
  cancelFriendRequest,
  getMe,
  recallHeader,
  getProfile,
  getUserPosts,
  logout,
  markNotificationsSeen,
  rejectFriendRequest,
  removeFriend,
  sendFriendRequest,
} from "../api.js";
import { renderAvatar } from "../ortak/avatar.js";
import { renderCover } from "../ortak/covers.js";
import { confirmDialog } from "../ortak/dialog.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton, skeleton } from "../ortak/skeleton.js";
import { hobbyIcon, icon } from "../ortak/icons.js";
import { createMenu } from "../ortak/menu.js";
import { renderPostCard } from "../ortak/post-card.js";
import { showWriteButton } from "../ortak/write-button.js";
import { goToLogin } from "../ortak/return-to.js";

const profileRoot = document.getElementById("profile-root");
const postsRoot = document.getElementById("posts-root");

const requestedUsername = new URLSearchParams(location.search).get("u");
let page = 1;

init();

async function init() {
  // Menüde hatırlanan kişi biliniyorsa menü ve profil beklemeden istenir; yanlış çıkarsa aşağıda düzeltilir
  const guess = requestedUsername ?? recallHeader()?.me?.username;
  const guessedMine = !requestedUsername || requestedUsername === recallHeader()?.me?.username;
  renderHeader(guessedMine ? "profil" : null);
  showWriteButton();
  showSkeleton(profileRoot, "profile");
  const early = guess ? getProfile(guess) : null;
  early?.catch(() => {});

  let me;
  try {
    me = await getMe();
  } catch (err) {
    if (err.status === 401) goToLogin();
    else replaceChildren(profileRoot, errorNotice(err.message));
    return;
  }

  const username = requestedUsername ?? me.username;
  const isMine = username.toLocaleLowerCase("tr-TR") === me.username;

  if (isMine !== guessedMine) renderHeader(isMine ? "profil" : null);
  await loadProfile(username, username === guess ? early : undefined);

  // Kendi profilimde: gönderiler "Yeni yorum var" etiketleriyle çizildikten SONRA görüldü sayılır,
  // ardından menü yeniden çizilir ve yeni yorum noktası söner
  if (isMine) {
    await markNotificationsSeen().catch(() => {});
    renderHeader("profil");
  }
}

async function loadProfile(username, request = getProfile(username)) {
  let profile;
  try {
    profile = await request;
  } catch (err) {
    replaceChildren(profileRoot, err.status === 404 ? notFound() : errorNotice(err.message));
    return;
  }

  document.title = `${profile.name} · Sakin Sosyal Ağ`;
  renderProfile(profile);
  // Arkadaşlık değişince gönderilerdeki yorum izni de değişir; liste baştan okunur
  await loadPosts(profile, { reset: true });
}

/* Profil kartı ---------------------------------------------------------------- */
/*
  Düzen (X/Twitter ve Letterboxd'taki gibi):
  - Üstte kişinin seçtiği desenli kapak (covers.js); fotoğraf şeridin üzerine taşar
  - Kişiyle ne yapılacağını gösteren düğme fotoğrafın hizasında, sağda
  - Altında ad, "@kullanıcı · N arkadaş", hakkında yazısı ve simgeli hobi etiketleri
  - Başkasının profilinde ortak hobiler yeşil ve "· ortak" yazısıyla vurgulanır
  - Sana istek göndermiş birinin profilinde kartın en üstünde Kabul et / Reddet şeridi
  - Geri alınamayan işlemler (arkadaşlıktan çıkar) açılır menünün içinde ve onay penceresiyle
*/

function renderProfile(profile) {
  const isMine = profile.friendship.status === "kendisi";
  const error = h("p", { class: "field__error profile__error", role: "alert" });
  const { controls, banner } = controlsFor(profile, error);

  const commonIds = new Set((profile.common_hobbies ?? []).map((hb) => hb.id));
  const hobbies = h("ul", { class: "chip-list", role: "list", "aria-label": isMine ? "Hobilerin" : "Hobileri" },
    profile.hobbies.map((hobby) => {
      const common = !isMine && commonIds.has(hobby.id);
      return h("li", {},
        h("span", { class: common ? "hobby-chip hobby-chip--icon hobby-chip--common" : "hobby-chip hobby-chip--icon" },
          hobbyIcon(hobby.slug),
          hobby.name,
          common ? h("span", { class: "hobby-chip__note" }, " · ortak") : null,
        ),
      );
    }),
  );

  const card = h("section", { class: "card profile profile--with-cover", "aria-labelledby": "profile-name" },
    banner,
    h("div", { class: "profile__cover", "aria-hidden": "true" }, renderCover(profile.cover)),
    h("div", { class: "profile__top" },
      renderAvatar(profile, { large: true }),
      h("div", { class: "profile__controls" }, controls),
    ),
    h("div", { class: "profile__identity" },
      h("h1", { class: "profile__name", id: "profile-name" }, profile.name),
      h("p", { class: "profile__username" }, `@${profile.username} · ${profile.friend_count} arkadaş`),
    ),
    profile.bio ? h("p", { class: "profile__bio" }, profile.bio) : null,
    hobbies,
    error,
  );

  replaceChildren(profileRoot, card);
}

function controlsFor(profile, error) {
  const { status, request_id: requestId } = profile.friendship;

  // Bir işlem bittiğinde profil yeniden okunur; düğme ve arkadaş sayısı güncellenir.
  // confirm verilmişse önce onay penceresi açılır; vazgeçilirse hiçbir şey yapılmaz.
  const run = (action, { confirm } = {}) => async () => {
    if (confirm && !(await confirmDialog(confirm))) return;
    const buttons = profileRoot.querySelectorAll(".profile__controls button, .profile__request button");
    buttons.forEach((b) => { b.disabled = true; });
    error.textContent = "";
    try {
      await action();
      await loadProfile(profile.username);
    } catch (err) {
      buttons.forEach((b) => { b.disabled = false; });
      error.textContent = err.message;
    }
  };

  const actionButton = (label, iconName, className, onClick) => {
    const el = h("button", { class: className, type: "button" }, icon(iconName, { size: 16 }), label);
    el.addEventListener("click", onClick);
    return el;
  };

  // Durum düğmesi: basınca açılır menü (ör. "Arkadaşsınız ▾" → Arkadaşlıktan çıkar)
  const statusMenu = (label, iconName, items) => createMenu({
    toggleClass: "btn profile__status-btn",
    toggleContent: [icon(iconName, { size: 16 }), h("span", {}, label), icon("chevron-down", { size: 14 })],
    label: `${label}: seçenekler`,
    items,
  });

  switch (status) {
    case "kendisi":
      return {
        controls: [
          h("a", { class: "btn", href: "profil-duzenle.html" }, icon("edit", { size: 16 }), "Profili düzenle"),
          createMenu({
            toggleContent: icon("dots", { size: 18 }),
            label: "Diğer seçenekler",
            items: [{
              label: "Kaydettiklerin",
              icon: "save",
              href: "kaydedilenler.html",
            }, {
              label: "Denemek istediklerin",
              icon: "bookmark",
              href: "kaydedilenler.html?liste=denemek",
            }, {
              label: "Nasıl kullanılır?",
              icon: "bulb",
              href: "nasil-kullanilir.html",
            }, {
              label: "Çıkış yap",
              icon: "logout",
              onSelect: async () => {
                await logout().catch(() => {});
                location.href = "index.html";
              },
            }],
          }),
        ],
      };

    case "yok":
      return {
        controls: [actionButton("Arkadaş ekle", "user-plus", "btn btn--primary", run(() => sendFriendRequest(profile.id)))],
      };

    case "istek_gonderildi":
      return {
        controls: requestId
          ? [statusMenu("İstek gönderildi", "clock", [
              { label: "İsteği geri çek", icon: "x", onSelect: run(() => cancelFriendRequest(requestId)) },
            ])]
          // Reddedilmiş istek: aynı kişiye yeniden istek atılamaz, yalnızca durum görünür
          : [h("span", { class: "btn profile__status-btn", "aria-disabled": "true" }, icon("clock", { size: 16 }), "İstek gönderildi")],
      };

    case "istek_geldi":
      return {
        controls: [],
        banner: h("div", { class: "profile__request" },
          h("p", {}, `${profile.name.split(" ")[0]} sana arkadaşlık isteği gönderdi.`),
          h("div", { class: "profile__request-actions" },
            actionButton("Kabul et", "user-check", "btn btn--small btn--primary", run(() => acceptFriendRequest(requestId))),
            actionButton("Reddet", "x", "btn btn--small btn--ghost", run(() => rejectFriendRequest(requestId))),
          ),
        ),
      };

    case "arkadas":
      return {
        controls: [statusMenu("Arkadaşsınız", "user-check", [{
          label: "Arkadaşlıktan çıkar",
          icon: "user-minus",
          danger: true,
          onSelect: run(() => removeFriend(profile.id), {
            confirm: {
              title: `${profile.name} arkadaş listenden çıkarılsın mı?`,
              message: "Birbirinizin gönderilerine artık yorum yazamazsınız. İstediğin zaman yeniden arkadaşlık isteği gönderebilirsin.",
              confirmLabel: "Çıkar",
              tone: "danger",
            },
          }),
        }])],
      };

    default:
      return { controls: [] };
  }
}

/* Gönderiler ------------------------------------------------------------------- */

async function loadPosts(profile, { reset }) {
  const isMine = profile.friendship.status === "kendisi";

  if (reset) {
    page = 1;
    replaceChildren(postsRoot,
      h("h2", { id: "posts-title" }, isMine ? "Gönderilerin" : "Gönderileri"),
      skeleton("posts"),
    );
  }

  let result;
  try {
    result = await getUserPosts(profile.username, page);
  } catch (err) {
    postsRoot.querySelector(".skeleton, .feed-more")?.replaceWith(errorNotice(err.message));
    return;
  }

  postsRoot.querySelector(".skeleton")?.remove();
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
