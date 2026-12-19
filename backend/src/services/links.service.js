// Gönderideki Spotify bağlantısının adı ve kapak resmi: paylaşılırken bir kez sorulur ve saklanır.
// Spotify'ın üyelik istemeyen oEmbed adresi kullanılır; gönderilen tek bilgi bağlantının kendisidir.
// Yanıt gelmezse gönderi yine paylaşılır, yalnızca kart olmaz (bağlantı metinde tıklanabilir kalır).
import { LINK_TIMEOUT_MS, MAX_LINK_IMAGE_BYTES, MAX_LINK_TITLE_LENGTH } from "../config.js";

const SPOTIFY_LINK = /https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{10,40})/;
// Kapak yalnızca Spotify'ın kendi görsel sunucularından indirilir
const IMAGE_HOST = /^(?:[a-z0-9-]+\.)+(?:spotifycdn\.com|scdn\.co)$/;

/** Metindeki ilk Spotify bağlantısı, izleme ekleri ("?si=...") atılmış hâliyle; yoksa null. */
export function findSpotifyUrl(text) {
  const match = SPOTIFY_LINK.exec(String(text ?? ""));
  return match ? `https://open.spotify.com/${match[1]}/${match[2]}` : null;
}

async function downloadCover(address, signal) {
  const url = new URL(address);
  if (url.protocol !== "https:" || !IMAGE_HOST.test(url.hostname)) return null;
  const res = await fetch(url, { signal, redirect: "error" });
  const type = /^image\/(jpeg|png|webp)\b/.exec(res.headers.get("content-type") ?? "")?.[1];
  if (!res.ok || !type || Number(res.headers.get("content-length")) > MAX_LINK_IMAGE_BYTES) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  return bytes.length <= MAX_LINK_IMAGE_BYTES ? `data:image/${type};base64,${bytes.toString("base64")}` : null;
}

/** findSpotifyUrl'in verdiği adres için { url, title, cover } (cover: data URL ya da null); bilgi alınamazsa null. */
export async function fetchSpotifyLink(url) {
  if (!url) return null;
  const signal = AbortSignal.timeout(LINK_TIMEOUT_MS); // iki isteğin toplamı için
  try {
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { signal, redirect: "error" });
    if (!res.ok) return null;
    const info = await res.json();
    const title = typeof info.title === "string" ? info.title.trim().slice(0, MAX_LINK_TITLE_LENGTH) : "";
    if (!title) return null;
    const cover = info.thumbnail_url ? await downloadCover(info.thumbnail_url, signal).catch(() => null) : null;
    return { url, title, cover };
  } catch {
    return null;
  }
}
