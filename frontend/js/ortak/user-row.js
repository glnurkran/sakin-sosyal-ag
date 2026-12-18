/*
  Kullanıcı satırı: Arama sonuçları, öneriler, gelen istekler ve arkadaş listesi.
  renderUserCard(card)     → UserCard nesnesi (api-sozlesmesi.md); arkadaşlık durumuna göre buton
  renderUserRow(user, ...) → serbest satır; butonları çağıran verir
  Bir işlem bitince satır, kişinin güncel profiliyle yeniden çizilir.
*/

import { acceptFriendRequest, cancelFriendRequest, getProfile, rejectFriendRequest, sendFriendRequest } from "../api.js";
import { renderAvatar } from "./avatar.js";
import { confirmDialog } from "./dialog.js";
import { h } from "./dom.js";

export function commonHobbyText(commonHobbies) {
  return commonHobbies.length
    ? `Ortak hobi: ${commonHobbies.map((hb) => hb.name).join(", ")}`
    : "Ortak hobiniz yok";
}

export function renderUserRow(user, { detail, actions = [] } = {}) {
  return h("li", { class: "user-row", dataset: { userId: user.id } },
    renderAvatar(user),
    h("div", { class: "user-row__info" },
      h("a", { class: "user-row__name", href: `profil.html?u=${encodeURIComponent(user.username)}` }, user.name),
      h("span", { class: "user-row__detail" }, `@${user.username}`, detail ? ` · ${detail}` : null),
      h("span", { class: "field__error user-row__error", role: "alert" }),
    ),
    actions.length ? h("div", { class: "user-row__actions" }, actions) : null,
  );
}

/**
 * Satırdaki bir buton: basılınca diğer butonları kilitler, işlem bitince onDone çalışır,
 * hata olursa satırın altında yumuşak bir mesaj gösterir.
 */
export function rowButton(label, className, action, { busyLabel = "Bekleyin…", onDone, confirm } = {}) {
  const button = h("button", { class: className, type: "button" }, label);
  button.addEventListener("click", async () => {
    // confirm: confirmDialog seçenekleri ({ title, message, confirmLabel, tone })
    if (confirm && !(await confirmDialog(confirm))) return;
    const row = button.closest(".user-row");
    const buttons = row.querySelectorAll("button");
    const error = row.querySelector(".user-row__error");
    buttons.forEach((b) => { b.disabled = true; });
    button.textContent = busyLabel;
    error.textContent = "";
    try {
      const result = await action();
      await onDone?.(row, result);
    } catch (err) {
      buttons.forEach((b) => { b.disabled = false; });
      button.textContent = label;
      error.textContent = err.message;
    }
  });
  return button;
}

/** onChange(friendship): istek gönderme, geri çekme, kabul gibi bir işlemden sonra yeni durumla çağrılır. */
export function renderUserCard(card, { onChange } = {}) {
  return renderUserRow(card.user, { detail: commonHobbyText(card.common_hobbies), actions: friendshipActions(card, onChange) });
}

function friendshipActions(card, onChange) {
  const { status, request_id: requestId } = card.friendship;
  const refresh = async (row) => {
    const profile = await getProfile(card.user.username);
    const fresh = renderUserCard({
      user: { id: profile.id, name: profile.name, username: profile.username, photo_url: profile.photo_url },
      common_hobbies: profile.common_hobbies,
      friendship: profile.friendship,
    }, { onChange });
    row.replaceWith(fresh);
    fresh.querySelector("button, a")?.focus();
    onChange?.(profile.friendship);
  };
  const small = "btn btn--small";

  switch (status) {
    case "yok":
      return [rowButton("İstek gönder", small, () => sendFriendRequest(card.user.id), { busyLabel: "Gönderiliyor…", onDone: refresh })];
    case "istek_gonderildi":
      return requestId
        ? [rowButton("İsteği geri çek", `${small} btn--ghost`, () => cancelFriendRequest(requestId), { busyLabel: "Geri çekiliyor…", onDone: refresh })]
        : [h("span", { class: "user-row__status" }, "İstek gönderildi")];
    case "istek_geldi":
      return [
        rowButton("Kabul et", `${small} btn--primary`, () => acceptFriendRequest(requestId), { busyLabel: "Kabul ediliyor…", onDone: refresh }),
        rowButton("Reddet", `${small} btn--ghost`, () => rejectFriendRequest(requestId), { busyLabel: "Reddediliyor…", onDone: refresh }),
      ];
    case "arkadas":
      return [h("span", { class: "user-row__status user-row__status--friend" }, "Arkadaşsınız")];
    default:
      return [];
  }
}
