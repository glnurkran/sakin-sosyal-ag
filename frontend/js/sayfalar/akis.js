/*
  Akış ekranı (ana sayfa)
  - Sekmeler: "Arkadaşlarım" + kullanıcının seçtiği hobiler
  - Üstte kullanıcının kendi alanı: selamlama, günlük hak, hobiye göre davet cümlesi, hobi kısayolları
  - Sayfa başına 10 gönderi; "Daha fazla yükle" ile bilinçli devam, sonsuz kaydırma yok
  - Akış bitince "Bugünlük bu kadar" kartı
  Seçili sekme adres çubuğunda tutulur: akis.html?sekme=kitap
*/

import { getFriendsFeed, getHobbyFeed, getMe, getQuota } from "../api.js";
import { h, replaceChildren, svg } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { renderAvatar } from "../ortak/avatar.js";
import { renderPostCard } from "../ortak/post-card.js";
import { endTextFor, greetingFor, promptFor } from "../ortak/prompts.js";
import { DAILY_LIMIT_MESSAGE, renderQuota } from "../ortak/quota.js";

const FRIENDS_TAB = { key: "arkadaslar", label: "Arkadaşlarım" };

const state = {
  me: null,
  tabs: [],
  activeKey: FRIENDS_TAB.key,
  page: 1,
  loadToken: 0, // sekme hızlı değişirse eski isteğin sonucu yok sayılır
};

const composerEl = document.getElementById("composer");
const tabsEl = document.getElementById("feed-tabs");
const panelEl = document.getElementById("feed-panel");

init();

async function init() {
  renderHeader("akis");
  try {
    state.me = await getMe();
  } catch (err) {
    if (err.status === 401) {
      location.href = "index.html";
      return;
    }
    replaceChildren(panelEl, errorNotice(err));
    return;
  }

  state.tabs = [FRIENDS_TAB, ...state.me.hobbies.map((hobby) => ({ key: hobby.slug, label: hobby.name, hobby }))];
  const requested = new URLSearchParams(location.search).get("sekme");
  state.activeKey = state.tabs.some((t) => t.key === requested) ? requested : FRIENDS_TAB.key;

  renderTabs();
  renderComposer();
  loadFeed({ reset: true });
}

/* Gönderi kutusu ve günlük hak ------------------------------------------- */

/*
  Kullanıcının kendi alanı (açık adaçayı zemin):
  - Selamlama ("İyi akşamlar, Deniz") ve günlük hak göstergesi
  - Davet kutusu: seçili sekmenin hobisine göre değişen soru; tıklayınca yazma ekranı açılır
  - Hobi kısayolları: yazma ekranını o hobi seçili açar
*/
async function renderComposer() {
  let quota = null;
  try {
    quota = await getQuota();
  } catch {
    /* hak bilgisi gelmezse kutu yine açılır; sunucu sınırı yine uygular */
  }

  const full = Boolean(quota && quota.left === 0);
  const head = h("div", { class: "composer__head" },
    h("p", { class: "composer__greeting" }, greetingFor(state.me.name)),
    quota ? renderQuota(quota, full ? `${quota.left}/${quota.limit}` : undefined) : null,
  );

  if (full) {
    replaceChildren(composerEl,
      h("section", { class: "composer", "aria-label": "Gönderi paylaş" },
        head,
        h("div", { class: "composer-trigger", "aria-disabled": "true" },
          renderAvatar(state.me),
          h("span", { class: "composer-trigger__placeholder" }, DAILY_LIMIT_MESSAGE),
        ),
      ),
    );
    return;
  }

  const trigger = h("a", {
    class: "composer-trigger",
    href: "gonderi-yaz.html",
    // Bir hobi sekmesindeyken açılırsa o hobi seçili gelir
    onClick: (event) => {
      const tab = activeTab();
      event.currentTarget.href = tab?.hobby ? `gonderi-yaz.html?hobi=${tab.hobby.slug}` : "gonderi-yaz.html";
    },
  },
    renderAvatar(state.me),
    h("span", { class: "composer-trigger__placeholder", id: "composer-prompt" }, promptFor(activeTab()?.hobby?.slug)),
    h("span", { class: "composer-trigger__action", "aria-hidden": "true" }, "Yaz"),
  );

  const shortcuts = h("div", { class: "composer__shortcuts" },
    h("span", { class: "composer__shortcuts-label" }, "Hangi hobin hakkında?"),
    h("ul", { class: "chip-list", role: "list" },
      state.me.hobbies.map((hobby) =>
        h("li", {}, h("a", { class: "chip-link", href: `gonderi-yaz.html?hobi=${hobby.slug}` }, hobby.name)),
      ),
    ),
  );

  replaceChildren(composerEl,
    h("section", { class: "composer", "aria-label": "Gönderi paylaş" }, head, trigger, shortcuts),
  );
}

function activeTab() {
  return state.tabs.find((t) => t.key === state.activeKey);
}

// Sekme değişince davet cümlesi de o hobiye göre değişir
function updateComposerPrompt() {
  const prompt = document.getElementById("composer-prompt");
  if (prompt) prompt.textContent = promptFor(activeTab()?.hobby?.slug);
}

/* Sekmeler ----------------------------------------------------------------- */

function renderTabs() {
  replaceChildren(tabsEl,
    state.tabs.map((tab) =>
      h("button", {
        class: "tab",
        type: "button",
        role: "tab",
        id: `tab-${tab.key}`,
        "aria-selected": tab.key === state.activeKey ? "true" : "false",
        "aria-controls": "feed-panel",
        tabindex: tab.key === state.activeKey ? "0" : "-1",
        onClick: () => selectTab(tab.key),
        onKeydown: onTabKeydown,
      }, tab.label),
    ),
  );
  panelEl.setAttribute("aria-labelledby", `tab-${state.activeKey}`);
}

function selectTab(key, { focus = false } = {}) {
  if (key === state.activeKey) return;
  state.activeKey = key;
  const url = new URL(location.href);
  if (key === FRIENDS_TAB.key) url.searchParams.delete("sekme");
  else url.searchParams.set("sekme", key);
  history.replaceState(null, "", url);
  renderTabs();
  updateComposerPrompt();
  if (focus) document.getElementById(`tab-${key}`)?.focus();
  loadFeed({ reset: true });
}

// Sol/sağ ok tuşlarıyla sekmeler arasında gezinme
function onTabKeydown(event) {
  const index = state.tabs.findIndex((t) => t.key === state.activeKey);
  let next = null;
  if (event.key === "ArrowRight") next = (index + 1) % state.tabs.length;
  if (event.key === "ArrowLeft") next = (index - 1 + state.tabs.length) % state.tabs.length;
  if (event.key === "Home") next = 0;
  if (event.key === "End") next = state.tabs.length - 1;
  if (next === null) return;
  event.preventDefault();
  selectTab(state.tabs[next].key, { focus: true });
}

/* Akış --------------------------------------------------------------------- */

async function loadFeed({ reset }) {
  const token = ++state.loadToken;
  const tab = state.tabs.find((t) => t.key === state.activeKey);

  if (reset) {
    state.page = 1;
    replaceChildren(panelEl, h("p", { class: "muted", "aria-busy": "true" }, "Yükleniyor…"));
  }

  let result;
  try {
    result = tab.hobby ? await getHobbyFeed(tab.hobby.slug, state.page) : await getFriendsFeed(state.page);
  } catch (err) {
    if (token !== state.loadToken) return;
    if (reset) {
      replaceChildren(panelEl, errorNotice(err));
    } else {
      // Sayfa yüklenemedi: aynı sayfayı yeniden deneyebilsin
      state.page -= 1;
      panelEl.querySelector(".feed-more")?.replaceWith(errorNotice(err), loadMoreButton());
    }
    return;
  }
  if (token !== state.loadToken) return;

  if (reset) {
    if (result.items.length === 0) {
      replaceChildren(panelEl, emptyState(tab));
      return;
    }
    // Sekmenin neyi gösterdiğini açıklayan kısa not (ör. arkadaş akışında başka hobilerin etiketleri görünebilir)
    const note = tab.hobby
      ? `${tab.hobby.name} hobisini seçen herkesin paylaşımları.`
      : "Arkadaşlarının tüm hobilerdeki paylaşımları.";
    replaceChildren(panelEl, h("p", { class: "tab-note" }, note), h("ul", { class: "post-list", role: "list" }));
  }

  const list = panelEl.querySelector(".post-list");
  const firstNew = result.items.length ? renderPostItems(list, result.items) : null;

  panelEl.querySelector(".feed-more")?.remove();
  panelEl.querySelector(".feed-end")?.remove();
  panelEl.append(result.has_more ? loadMoreButton() : feedEnd());

  // "Daha fazla yükle" sonrası klavye odağı yeni gelen ilk gönderiye geçer
  if (!reset && firstNew) firstNew.querySelector("a")?.focus();
}

function renderPostItems(list, posts) {
  let first = null;
  posts.forEach((post) => {
    const item = h("li", {}, renderPostCard(post));
    if (!first) first = item;
    list.append(item);
  });
  return first;
}

function loadMoreButton() {
  const button = h("button", { class: "btn", type: "button" }, "Daha fazla yükle");
  button.addEventListener("click", async () => {
    button.disabled = true;
    button.textContent = "Yükleniyor…";
    state.page += 1;
    await loadFeed({ reset: false });
  });
  return h("div", { class: "feed-more" }, button);
}

// Akış sonu: başlık hep aynı, alt cümle ve simge sekmenin hobisine göre değişir
function feedEnd() {
  const slug = activeTab()?.hobby?.slug;
  return h("div", { class: "feed-end", role: "status" },
    endIcon(slug),
    h("p", { class: "feed-end__title" }, "Bugünlük bu kadar."),
    h("p", { class: "feed-end__text" }, endTextFor(slug)),
  );
}

function emptyState(tab) {
  if (!tab.hobby) {
    const firstHobbyTab = state.tabs.find((t) => t.hobby);
    return h("div", { class: "empty-state" },
      h("p", { class: "empty-state__title" }, "Henüz arkadaşın yok."),
      h("p", { class: "empty-state__text" }, "Hobi sekmelerine göz atıp biriyle tanışabilirsin."),
      firstHobbyTab
        ? h("button", { class: "btn", type: "button", onClick: () => selectTab(firstHobbyTab.key, { focus: true }) }, `${firstHobbyTab.label} sekmesine git`)
        : null,
    );
  }
  return h("div", { class: "empty-state" },
    h("p", { class: "empty-state__title" }, "Bu sekmede henüz gönderi yok."),
    h("p", { class: "empty-state__text" }, "İlk paylaşan sen olabilirsin."),
  );
}

function errorNotice(err) {
  return h("p", { class: "notice notice--error", role: "alert" }, err.message);
}

// Sade, tek renkli çizgi simgeler (48×48): kitap, nota, ayakkabı izi, film şeridi, iki kişi
const END_ICONS = {
  kitap: [
    "M24 12c-4-3-10-4-17-3v27c7-1 13 0 17 3 4-3 10-4 17-3V9c-7-1-13 0-17 3z",
    "M24 12v27",
  ],
  muzik: [
    "M19 34V12l18-4v22",
    "M19 18l18-4",
    "M14 39a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
    "M32 35a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  ],
  spor: [
    "M8 31c0-3 2-5 5-5h5l4-7 6 3c2 1 3 3 5 4l6 2c2 .7 3 2 3 4v3H8z",
    "M8 34h32",
    "M22 22l3 2M25 19.5l3 2",
  ],
  "film-dizi": [
    "M8 12h32v24H8z",
    "M14 12v24M34 12v24",
    "M8 18h6M8 24h6M8 30h6M34 18h6M34 24h6M34 30h6",
  ],
  arkadaslar: [
    "M17 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12z",
    "M31 24a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
    "M6 38c0-6 5-11 11-11s11 5 11 11",
    "M27 30c1.2-.7 2.6-1 4-1 5 0 9 4 9 9",
  ],
};

function endIcon(slug) {
  const paths = END_ICONS[slug ?? "arkadaslar"] ?? END_ICONS.kitap;
  return svg("svg", { class: "feed-end__icon", viewBox: "0 0 48 48", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
    ...paths.map((d) => svg("path", { d })),
  );
}
