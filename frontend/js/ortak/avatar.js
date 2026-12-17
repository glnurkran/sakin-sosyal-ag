/*
  Avatar: kullanıcının fotoğrafı varsa fotoğraf, yoksa ya da yüklenemezse adının baş harfleri.
  Yalnızca http/https bağlantıları, sunucuda kayıtlı fotoğraflar (/uploads/...) ve profil düzenlemede hazırlanan görsel verisi (data:image/...) gösterilir.
*/

import { h } from "./dom.js";
import { initials } from "./format.js";

const SAFE_PHOTO = /^(https?:\/\/|data:image\/(jpeg|png|webp);base64,|\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$)/i;

const TONE_COUNT = 6;

/**
  1–6 arası sabit bir ton: aynı kişi her ekranda aynı renkte görünür.
  Kullanıcı numarası (id) sırayla verildiği için art arda kayıt olanlar hep farklı tonda olur;
  id yoksa (ör. profil düzenlemedeki önizleme) kullanıcı adından hesaplanır.
*/
function toneFor(user) {
  if (Number.isInteger(user.id) && user.id > 0) return ((user.id - 1) % TONE_COUNT) + 1;
  const key = String(user.username ?? user.name ?? "");
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
  return (hash % TONE_COUNT) + 1;
}

/** size: "nav" (menüdeki küçük simge) | varsayılan | large: true (profil) */
export function renderAvatar(user, { large = false, size } = {}) {
  const sizeClass = large ? " avatar--large" : size === "nav" ? " avatar--nav" : "";
  const el = h("span", { class: `avatar avatar--tone-${toneFor(user)}${sizeClass}`, "aria-hidden": "true" });

  if (user.photo_url && SAFE_PHOTO.test(user.photo_url)) {
    const img = h("img", { src: user.photo_url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => el.replaceChildren(initials(user.name)));
    el.append(img);
  } else {
    el.append(initials(user.name));
  }
  return el;
}
