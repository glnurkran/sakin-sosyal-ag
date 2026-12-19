/*
  Bildirimler ekranı: bildirimler.html
  - Bana gelen istekler, kabul edilen isteklerim, gönderilerime gelen yorum ve tepkiler, yorumlarıma gelen yanıtlar; yeniden eskiye
  - Sayı yok; son bakıştan sonra gelenler yalnızca hafifçe vurgulanır ("yeni")
  - Liste çizildikten SONRA "görüldü" kaydedilir; menüdeki nokta o anda söner
  - Kullanıcı metni (yorum alıntısı) textContent ile basılır
*/

import { getNotifications, markNotificationsSeen } from "../api.js";
import { renderAvatar } from "../ortak/avatar.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { fullDate, quote, REACTION_NOTES, relativeTime } from "../ortak/format.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { showWriteButton } from "../ortak/write-button.js";
import { goToLogin } from "../ortak/return-to.js";

const root = document.getElementById("notifications-root");

init();

async function init() {
  renderHeader("bildirimler");
  showWriteButton();
  showSkeleton(root, "list");

  let items;
  try {
    items = await getNotifications();
  } catch (err) {
    if (err.status === 401) {
      goToLogin();
      return;
    }
    replaceChildren(root, h("p", { class: "notice notice--error", role: "alert" }, err.message));
    return;
  }

  if (items.length === 0) {
    replaceChildren(root,
      h("div", { class: "empty-state" },
        h("p", { class: "empty-state__title" }, "Şimdilik yeni bir şey yok."),
        h("p", { class: "empty-state__text" }, "Biri sana istek gönderdiğinde ya da gönderine yorum yazıp tepki verdiğinde burada görünür."),
      ),
    );
  } else {
    replaceChildren(root, h("ul", { class: "notification-list", role: "list" }, items.map(renderNotification)));
  }

  try {
    await markNotificationsSeen();
    renderHeader("bildirimler");
  } catch {
    /* görüldü kaydedilemezse nokta bir sonraki açılışta da görünür; sorun değil */
  }
}

function renderNotification(item) {
  const name = h("strong", {}, item.user.name);
  const profileHref = `profil.html?u=${encodeURIComponent(item.user.username)}`;
  let text;
  let href;
  let action;

  if (item.type === "istek" && item.request_status === "kabul") {
    // Kabul edilen istek listeden düşmez; artık arkadaş olunduğu söylenir
    text = [name, " sana arkadaşlık isteği gönderdi. Artık arkadaşsınız."];
    href = profileHref;
    action = "Profili gör";
  } else if (item.type === "istek") {
    text = [name, " sana arkadaşlık isteği gönderdi."];
    href = "arkadaslar.html";
    action = "İsteklere git";
  } else if (item.type === "kabul") {
    text = [name, " arkadaşlık isteğini kabul etti."];
    href = profileHref;
    action = "Profili gör";
  } else if (item.type === "tepki") {
    text = [name, ` ${REACTION_NOTES[item.reaction_type]}: `, h("span", { class: "notification__excerpt" }, quote(item.excerpt))];
    href = `gonderi.html?id=${item.post_id}`;
    action = "Gönderiyi gör";
  } else if (item.type === "yanit") {
    text = [name, " yorumuna yanıt verdi: ", h("span", { class: "notification__excerpt" }, quote(item.excerpt))];
    href = `gonderi.html?id=${item.post_id}#comment-${item.id.split("-")[1]}`;
    action = "Yanıtı gör";
  } else {
    text = [name, " gönderine yorum yazdı: ", h("span", { class: "notification__excerpt" }, quote(item.excerpt))];
    href = `gonderi.html?id=${item.post_id}#comment-${item.id.split("-")[1]}`;
    action = "Yorumu gör";
  }

  return h("li", { class: item.is_new ? "notification notification--new" : "notification" },
    h("a", { href: profileHref, class: "notification__avatar", tabindex: "-1", "aria-hidden": "true" }, renderAvatar(item.user)),
    h("div", { class: "notification__body" },
      h("p", { class: "notification__text" },
        item.is_new ? h("span", { class: "visually-hidden" }, "Yeni: ") : null,
        text,
      ),
      h("p", { class: "notification__meta" },
        h("time", { datetime: item.created_at, title: fullDate(item.created_at) }, relativeTime(item.created_at)),
        " · ",
        h("a", { href }, action),
      ),
    ),
    item.is_new ? h("span", { class: "dot dot--inline", "aria-hidden": "true" }) : null,
  );
}
