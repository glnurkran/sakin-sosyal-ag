/*
  Avatar: kullanıcının fotoğrafı varsa fotoğraf, yoksa ya da yüklenemezse adının baş harfleri.
  Yalnızca http/https bağlantıları ve profil düzenlemede hazırlanan görsel verisi (data:image/...) gösterilir.
*/

const SAFE_PHOTO = /^(https?:\/\/|data:image\/(jpeg|png|webp);base64,)/i;

import { h } from "./dom.js";
import { initials } from "./format.js";

export function renderAvatar(user, { large = false } = {}) {
  const el = h("span", { class: large ? "avatar avatar--large" : "avatar", "aria-hidden": "true" });

  if (user.photo_url && SAFE_PHOTO.test(user.photo_url)) {
    const img = h("img", { src: user.photo_url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => el.replaceChildren(initials(user.name)));
    el.append(img);
  } else {
    el.append(initials(user.name));
  }
  return el;
}
