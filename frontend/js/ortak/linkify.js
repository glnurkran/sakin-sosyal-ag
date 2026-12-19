/*
  Metindeki http(s) bağlantılarını tıklanabilir yapar ve Spotify kartını çizer.
  - Metin yine textContent ile basılır; bağlantı dışındaki hiçbir şey HTML sayılmaz
  - Bağlantılar yeni sekmede açılır, adres kısaltılarak gösterilir (tamamı title'da)
*/

import { h } from "./dom.js";

const LINK = /https?:\/\/[^\s<>"“”]+/gi;
const TRAILING = /[.,;:!?)\]}'’…]+$/; // cümlenin noktalaması bağlantıya dahil değildir
const SPOTIFY = /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{10,40})/;
const SPOTIFY_KINDS = { track: "Şarkı", album: "Albüm", playlist: "Çalma listesi", artist: "Sanatçı", episode: "Bölüm", show: "Podcast" };
const SAFE_COVER = /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/;

/** "Bak https://a.com." → [{ text }, { url }, { text }] */
export function splitLinks(text) {
  const parts = [];
  let from = 0;
  for (const match of text.matchAll(LINK)) {
    const url = match[0].replace(TRAILING, "");
    if (!URL.canParse(url)) continue;
    if (match.index > from) parts.push({ text: text.slice(from, match.index) });
    parts.push({ url });
    from = match.index + url.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

export function shortUrl(url) {
  const { hostname, pathname } = new URL(url);
  const path = pathname.length > 18 ? `${pathname.slice(0, 17)}…` : pathname;
  return hostname.replace(/^www\./, "") + (path === "/" ? "" : path);
}

const spotifyKey = (url) => SPOTIFY.exec(url)?.slice(1).join("/") ?? null;

export const hasSpotifyLink = (text) => splitLinks(text).some((part) => part.url && spotifyKey(part.url));

const externalLink = (url, props, ...children) => h("a", { href: url, target: "_blank", rel: "noopener noreferrer nofollow", ...props }, ...children);

/** Metnin düğümleri. card verilirse aynı şarkının adresi yazıda tekrarlanmaz; geriye yazı kalmazsa boş dizi. */
export function linkedText(text, card = null) {
  const hidden = card && spotifyKey(card.url);
  const parts = splitLinks(text).filter((part) => !part.url || !hidden || spotifyKey(part.url) !== hidden);
  if (parts.every((part) => !part.url && !part.text.trim())) return [];
  if (parts[0].text) parts[0].text = parts[0].text.trimStart();
  if (parts.at(-1).text) parts.at(-1).text = parts.at(-1).text.trimEnd();
  return parts.map((part) => (part.url
    ? externalLink(part.url, { class: "text-link", title: part.url }, shortUrl(part.url))
    : part.text));
}

/** Spotify kartı: kapak, ad, tür ve "Spotify'da aç". Çalma düğmesi yok; akış sessiz kalır. */
export function renderLinkCard(link) {
  const kind = SPOTIFY_KINDS[SPOTIFY.exec(link?.url ?? "")?.[1]];
  if (!kind) return null;
  return externalLink(link.url, { class: "link-card" },
    SAFE_COVER.test(link.image_url ?? "")
      ? h("img", { class: "link-card__cover", src: link.image_url, alt: "", width: "64", height: "64", loading: "lazy", decoding: "async" })
      : null,
    h("span", { class: "link-card__body" },
      h("span", { class: "link-card__title" }, link.title),
      h("span", { class: "link-card__kind" }, `${kind} · `, h("span", { class: "link-card__open" }, "Spotify’da aç")),
    ),
  );
}
