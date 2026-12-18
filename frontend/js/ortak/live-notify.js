/*
  Anlık bildirim kutuları: hangi sayfada olursan ol, yeni bir arkadaşlık isteği, kabul, gönderine yorum ya da
  tepki, yorumuna yanıt gelince ekranın üst köşesinde türüne özel simgeli küçük bir kutu belirir (birkaç saniye sonra kaybolur).
  - Bildirimler 20 saniyede bir sorulur (yalnızca sekme açıkken); sekmeye dönülünce hemen sorulur.
  - Hangi bildirimlerin gösterildiği tarayıcıda kişi başına saklanır; aynı bildirim iki kez çıkmaz.
  - İlk açılışta var olan bildirimler sessizce "gösterildi" sayılır; yalnızca bundan sonra gelenler çıkar.
  - Aynı anda en fazla 3 kutu; fazlası için "ve N bildirim daha" kutusu.
  - Yeni bildirim gelince üst menüdeki noktalar da yenilenir (onRefresh).
  - Kullanıcı metni (ad, yorum alıntısı) textContent ile basılır.
*/

import { getNotifications } from "../api.js";
import { renderAvatar } from "./avatar.js";
import { showBellBubble } from "./bell-bubble.js";
import { h } from "./dom.js";
import { quote, REACTION_NOTES } from "./format.js";
import { icon } from "./icons.js";

const POLL_MS = 20000;
const SHOW_MS = 6000;
const MAX_TOASTS = 3;
const MAX_REMEMBERED = 300;
const STORAGE_KEY = "sakin-gosterilen-bildirimler";

const BADGE_ICON = { istek: "user-plus", kabul: "user-check", yorum: "message", yanit: "reply" };
const REACTION_BADGE = { onerdim: "thumb-up", ilham_aldim: "bulb", denemek_istiyorum: "bookmark" };

let started = false;
let userId = null;
let onRefresh = null;
let stack = null;
let polling = false;

/** Giriş yapılmış sayfalarda bir kez çağrılır (üst menü çizilirken). */
export function startLiveNotifications(me, refresh) {
  onRefresh = refresh;
  if (started || !me) return;
  started = true;
  userId = me.id;

  poll();
  setInterval(() => { if (!document.hidden) poll(); }, POLL_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
}

function loadShown() {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return Array.isArray(all[userId]) ? all[userId] : null;
  } catch {
    return null;
  }
}

function saveShown(ids) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    all[userId] = ids.slice(-MAX_REMEMBERED);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    /* depolama kapalıysa kutular yine çıkar, yalnızca tekrar edebilir */
  }
}

async function poll() {
  if (polling) return;
  polling = true;
  try {
    const items = await getNotifications();
    showBellBubble(items, userId); // zilin altındaki küçük, simgeli baloncuk
    const shown = loadShown();
    const currentIds = items.map((item) => item.id);

    if (shown === null) {
      // İlk kez: var olanları göstermeden kaydet
      saveShown(currentIds);
      return;
    }

    const known = new Set(shown);
    const fresh = items.filter((item) => !known.has(item.id));
    if (fresh.length === 0) return;

    saveShown([...shown, ...fresh.map((item) => item.id)]);
    // Liste yeniden eskiye gelir; en eskisi önce çıksın ki en yenisi en üstte dursun
    const visible = fresh.slice(0, MAX_TOASTS).reverse();
    visible.forEach(showToast);
    if (fresh.length > MAX_TOASTS) showMoreToast(fresh.length - MAX_TOASTS);
    onRefresh?.();
  } catch {
    /* ağ hatası ya da oturum kapandı: sessizce bir sonraki turu bekle */
  } finally {
    polling = false;
  }
}

function describe(item) {
  const name = h("strong", {}, item.user.name);
  if (item.type === "istek" && item.request_status === "kabul") {
    return {
      text: [name, " sana arkadaşlık isteği gönderdi. Artık arkadaşsınız."],
      href: `profil.html?u=${encodeURIComponent(item.user.username)}`,
      label: "Profili gör",
    };
  }
  if (item.type === "istek") {
    return { text: [name, " sana arkadaşlık isteği gönderdi."], href: "arkadaslar.html", label: "İsteklere git" };
  }
  if (item.type === "kabul") {
    return {
      text: [name, " arkadaşlık isteğini kabul etti."],
      href: `profil.html?u=${encodeURIComponent(item.user.username)}`,
      label: "Profili gör",
    };
  }
  if (item.type === "tepki") {
    return {
      text: [name, ` ${REACTION_NOTES[item.reaction_type]}: `, h("span", { class: "toast__excerpt" }, quote(item.excerpt))],
      href: `gonderi.html?id=${item.post_id}`,
      label: "Gönderiyi gör",
    };
  }
  const commentHref = `gonderi.html?id=${item.post_id}#comment-${item.id.split("-")[1]}`;
  if (item.type === "yanit") {
    return {
      text: [name, " yorumuna yanıt verdi: ", h("span", { class: "toast__excerpt" }, quote(item.excerpt))],
      href: commentHref,
      label: "Yanıtı gör",
    };
  }
  return {
    text: [name, " gönderine yorum yazdı: ", h("span", { class: "toast__excerpt" }, quote(item.excerpt))],
    href: commentHref,
    label: "Yorumu gör",
  };
}

function ensureStack() {
  if (stack && stack.isConnected) return stack;
  stack = h("div", { class: "toast-stack", role: "status", "aria-live": "polite", "aria-label": "Yeni bildirimler" });
  document.body.append(stack);
  return stack;
}

function showToast(item) {
  const { text, href, label } = describe(item);
  const toast = h("div", { class: `toast toast--${item.type}` },
    h("span", { class: "toast__avatar" },
      renderAvatar(item.user),
      h("span", { class: "toast__badge", "aria-hidden": "true" }, icon(BADGE_ICON[item.type] ?? REACTION_BADGE[item.reaction_type] ?? "bell", { size: 13 })),
    ),
    h("a", { class: "toast__body", href },
      h("span", { class: "toast__text" }, text),
      h("span", { class: "toast__action" }, label),
    ),
  );
  mount(toast);
}

function showMoreToast(count) {
  const toast = h("div", { class: "toast" },
    h("span", { class: "toast__avatar" },
      h("span", { class: "toast__icon", "aria-hidden": "true" }, icon("bell", { size: 18 })),
    ),
    h("a", { class: "toast__body", href: "bildirimler.html" },
      h("span", { class: "toast__text" }, `ve ${count} bildirim daha`),
      h("span", { class: "toast__action" }, "Bildirimlere git"),
    ),
  );
  mount(toast);
}

/** Kutuyu yığına ekler; kapat düğmesi, üzerine gelince bekleme ve kendiliğinden kapanma. */
function mount(toast) {
  const close = h("button", { class: "toast__close", type: "button", "aria-label": "Bildirimi kapat" }, icon("x", { size: 14 }));
  toast.append(close);

  let timer = null;
  const remove = () => {
    clearTimeout(timer);
    toast.classList.add("is-leaving");
    // Hareket kapalıysa (prefers-reduced-motion) animationend gelmez; kısa bir süre sonra yine kaldır
    setTimeout(() => toast.remove(), 200);
  };
  const schedule = () => { clearTimeout(timer); timer = setTimeout(remove, SHOW_MS); };

  close.addEventListener("click", remove);
  toast.addEventListener("mouseenter", () => clearTimeout(timer));
  toast.addEventListener("mouseleave", schedule);
  toast.addEventListener("focusin", () => clearTimeout(timer));
  toast.addEventListener("focusout", schedule);

  ensureStack().prepend(toast);
  schedule();
}
