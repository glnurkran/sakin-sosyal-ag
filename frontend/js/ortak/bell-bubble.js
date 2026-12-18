/*
  Zil baloncuğu: görülmemiş bir şey varsa üst menüdeki zilin altında birkaç saniyeliğine belirir, sonra söner.
  - Ne geldiği simgeyle anlatılır: kişi (istek, kabul), konuşma balonu (yorum, yanıt), başparmak (tepki). Sayı yok.
  - Aynı bildirim için sekme açıkken bir kez çıkar; site yeniden açılınca hâlâ görülmemişse yine çıkar.
  - Bildirimler sayfasında çıkmaz (liste zaten ekranda). Tıklanınca o sayfaya gider.
  Ayrıntılı kutular live-notify.js'tedir; ekran okuyucuya haberi onlar verir, bu yüzden baloncuk aria-hidden.
*/

import { h } from "./dom.js";
import { icon } from "./icons.js";

const SHOW_MS = 5000;
const FADE_MS = 500;
const STORAGE_KEY = "sakin-zil-baloncugu";

const GROUPS = [
  { icon: "user-plus", types: ["istek", "kabul"] },
  { icon: "message", types: ["yorum", "yanit"] },
  { icon: "thumb-up", types: ["tepki"] },
];

let bubble = null;
let timers = [];

/** items: GET /api/notifications yanıtı. */
export function showBellBubble(items, userId) {
  const unseen = items.filter((item) => item.is_new);
  const known = new Set(recall());
  const keyOf = (item) => `${userId}:${item.id}`;
  const fresh = unseen.filter((item) => !known.has(keyOf(item)));
  if (fresh.length === 0) return;
  remember(unseen.map(keyOf));

  const bell = document.querySelector("#app-header .app-nav__link--icon");
  if (!bell || bell.getAttribute("aria-current") === "page") return;
  open(bell, GROUPS.filter((group) => fresh.some((item) => group.types.includes(item.type))));
}

function open(bell, groups) {
  close();
  bubble = h("a", { class: "bell-bubble", href: "bildirimler.html", tabindex: "-1", "aria-hidden": "true" },
    groups.map((group) => icon(group.icon, { size: 18 })),
  );
  document.body.append(bubble);

  // Zilin ortasına hizalanır, ekrandan taşmaz; ok ucu her durumda zili gösterir
  const rect = bell.getBoundingClientRect();
  const center = rect.left + rect.width / 2;
  const width = bubble.offsetWidth;
  const left = Math.max(8, Math.min(center - width / 2, document.documentElement.clientWidth - width - 8));
  bubble.style.left = `${left}px`;
  bubble.style.top = `${rect.bottom + 8}px`;
  bubble.style.setProperty("--arrow-left", `${center - left}px`);

  timers = [
    setTimeout(() => bubble?.classList.add("is-leaving"), SHOW_MS),
    setTimeout(close, SHOW_MS + FADE_MS),
  ];
  window.addEventListener("resize", close, { once: true });
}

function close() {
  timers.forEach(clearTimeout);
  window.removeEventListener("resize", close);
  bubble?.remove();
  bubble = null;
}

function recall() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? [];
  } catch {
    return [];
  }
}

function remember(keys) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {
    /* depolama kapalı: baloncuk her sayfada yeniden çıkabilir */
  }
}
