/*
  Akış ekranı (ana sayfa)
  - Sekmeler: "Arkadaşlarım" + kullanıcının seçtiği hobiler; simge üstte, yazı altta kutucuklar
  - Üstte kullanıcının kendi alanı: selamlama, günlük hak, hobiye göre davet cümlesi, hobi kısayolları
  - Sayfa başına 10 gönderi; "Daha fazla yükle" ile bilinçli devam, sonsuz kaydırma yok
  - Akış açıkken yeni gönderi gelirse liste kendiliğinden oynamaz; "Yeni gönderiler var" düğmesi çıkar
  - Akış bitince "Bugünlük bu kadar" kartı
  Seçili sekme adres çubuğunda tutulur: akis.html?sekme=kitap
*/

import { getFriendsFeed, getHobbyFeed, getMe, getQuota } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { renderAvatar } from "../ortak/avatar.js";
import { hobbyIcon } from "../ortak/icons.js";
import { helpCard } from "../ortak/help.js";
import { renderPostCard } from "../ortak/post-card.js";
import { endTextFor, greetingFor, promptFor } from "../ortak/prompts.js";
import { DAILY_LIMIT_MESSAGE, renderQuota } from "../ortak/quota.js";
import { showWriteButton } from "../ortak/write-button.js";
import { goToLogin } from "../ortak/return-to.js";

const FRIENDS_TAB = { key: "arkadaslar", label: "Arkadaşlarım" };

const state = {
  me: null,
  tabs: [],
  activeKey: FRIENDS_TAB.key,
  page: 1,
  loadToken: 0, // sekme hızlı değişirse eski isteğin sonucu yok sayılır
  firstPage: null, // ekrandaki akışın ilk sayfası (metin olarak); arka planda yenilenirken karşılaştırılır
};

// Açılmış sekmeler bellekte kalır: geri dönünce hemen görünür, arka planda yenilenir
const openedTabs = new Map(); // sekme anahtarı → { nodes, page, firstPage }

const composerEl = document.getElementById("composer");
const tabsEl = document.getElementById("feed-tabs");
const panelEl = document.getElementById("feed-panel");
const newEl = document.getElementById("feed-new");

const NEW_POSTS_MS = 60000; // yeni gönderi var mı diye bakma aralığı (yalnızca sekme açıkken)

init();

async function init() {
  renderHeader("akis");
  showSkeleton(composerEl, "composer");
  showSkeleton(panelEl, "posts");
  // Günlük hak ve arkadaş akışı, kullanıcı bilgisi beklenmeden aynı anda istenir
  const early = { quota: getQuota(), feed: new URLSearchParams(location.search).has("sekme") ? null : getFriendsFeed(1) };
  early.quota.catch(() => {});
  early.feed?.catch(() => {});
  try {
    state.me = await getMe();
  } catch (err) {
    if (err.status === 401) {
      goToLogin();
      return;
    }
    replaceChildren(panelEl, errorNotice(err));
    return;
  }

  state.tabs = [FRIENDS_TAB, ...state.me.hobbies.map((hobby) => ({ key: hobby.slug, label: hobby.name, hobby }))];
  const requested = new URLSearchParams(location.search).get("sekme");
  state.activeKey = state.tabs.some((t) => t.key === requested) ? requested : FRIENDS_TAB.key;

  renderTabs();
  renderComposer(early.quota);
  const help = helpCard(state.me.id); // ilk girişte kısa açıklama
  if (help) composerEl.after(help);
  // Yazma alanı yukarıda kalınca sağ alttaki kalem devreye girer; hobi sekmesindeyken o hobi seçili açılır
  showWriteButton({ hideWhile: composerEl, hrefFor: composeUrl, quotaRequest: early.quota });
  loadFeed({ reset: true, request: early.feed });
  setInterval(() => { if (!document.hidden) checkNewPosts(); }, NEW_POSTS_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkNewPosts(); });

  // Akıştan bir gönderi "⋯ → Sil" ile silinince günlük hak geri gelebilir; yazma alanı yenilenir
  window.addEventListener("sakin:post-deleted", () => {
    openedTabs.clear(); // silinen gönderi başka sekmede de duruyor olabilir
    renderComposer();
  });
}

/* Gönderi kutusu ve günlük hak ------------------------------------------- */

/*
  Kullanıcının kendi alanı (açık adaçayı zemin):
  - Selamlama ("İyi akşamlar, Deniz") ve günlük hak göstergesi
  - Davet kutusu: seçili sekmenin hobisine göre değişen soru; tıklayınca yazma ekranı açılır
  - Hobi kısayolları: yazma ekranını o hobi seçili açar
*/
async function renderComposer(quotaRequest = getQuota()) {
  let quota = null;
  try {
    quota = await quotaRequest;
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
        h("p", { class: "composer__full" }, DAILY_LIMIT_MESSAGE),
      ),
    );
    return;
  }

  const trigger = h("a", {
    class: "composer-trigger",
    href: "gonderi-yaz.html",
    // Bir hobi sekmesindeyken açılırsa o hobi seçili gelir
    onClick: (event) => { event.currentTarget.href = composeUrl(); },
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

function composeUrl() {
  const tab = activeTab();
  return tab?.hobby ? `gonderi-yaz.html?hobi=${tab.hobby.slug}` : "gonderi-yaz.html";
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
      }, hobbyIcon(tab.key, { size: 26 }), tab.label), // sekme anahtarı simgenin adıyla aynı
    ),
  );
  panelEl.setAttribute("aria-labelledby", `tab-${state.activeKey}`);
}

function selectTab(key, { focus = false } = {}) {
  if (key === state.activeKey) return;
  if (state.firstPage !== null) {
    openedTabs.set(state.activeKey, { nodes: [...panelEl.childNodes], page: state.page, firstPage: state.firstPage });
  }
  state.activeKey = key;
  newEl.replaceChildren();
  const url = new URL(location.href);
  if (key === FRIENDS_TAB.key) url.searchParams.delete("sekme");
  else url.searchParams.set("sekme", key);
  history.replaceState(null, "", url);
  renderTabs();
  updateComposerPrompt();
  if (focus) document.getElementById(`tab-${key}`)?.focus();

  const opened = openedTabs.get(key);
  if (!opened) {
    loadFeed({ reset: true });
    return;
  }
  panelEl.replaceChildren(...opened.nodes);
  state.page = opened.page;
  state.firstPage = opened.firstPage;
  refreshQuietly();
}

const fetchPage = (tab, page) => (tab.hobby ? getHobbyFeed(tab.hobby.slug, page) : getFriendsFeed(page));

/** Ekrandaki ilk sayfada olmayan, başkasına ait bir gönderi geldiyse düğmeyi gösterir. Sayı yazmaz. */
async function checkNewPosts() {
  if (state.firstPage === null || newEl.hasChildNodes()) return;
  const token = state.loadToken;
  const tab = activeTab();
  const shown = JSON.parse(state.firstPage).items;
  let result;
  try {
    result = await fetchPage(tab, 1);
  } catch {
    return; // bağlantı yok: bir sonraki denemede bakılır
  }
  if (token !== state.loadToken || newEl.hasChildNodes()) return;
  // Silinen gönderi yüzünden yukarı kayan eskiler "yeni" sayılmasın: yalnızca en üsttekinden sonra yazılanlar
  const newest = shown[0]?.created_at ?? "";
  const known = new Set(shown.map((post) => post.id));
  if (!result.items.some((post) => !post.is_mine && !known.has(post.id) && post.created_at >= newest)) return;

  newEl.replaceChildren(h("button", {
    class: "btn btn--primary btn--small",
    type: "button",
    onClick: () => {
      loadFeed({ reset: true });
      tabsEl.scrollIntoView({ block: "center" });
      document.getElementById(`tab-${state.activeKey}`)?.focus({ preventScroll: true });
    },
  }, "Yeni gönderiler var"));
}

/** Bellekten gösterilen sekmeyi arka planda yeniler; değişiklik yoksa ekrana dokunmaz. */
async function refreshQuietly() {
  const token = ++state.loadToken;
  const tab = activeTab();
  try {
    const result = await fetchPage(tab, 1);
    if (token !== state.loadToken || JSON.stringify(result) === state.firstPage) return;
    state.page = 1;
    drawFirstPage(tab, result);
  } catch {
    /* yenilenemedi: eldeki akış görünmeye devam eder */
  }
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

async function loadFeed({ reset, request }) {
  const token = ++state.loadToken;
  const tab = state.tabs.find((t) => t.key === state.activeKey);

  if (reset) {
    state.page = 1;
    state.firstPage = null;
    newEl.replaceChildren();
    showSkeleton(panelEl, "posts");
  }

  let result;
  try {
    result = await (request ?? fetchPage(tab, state.page));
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
    drawFirstPage(tab, result);
    return;
  }
  const firstNew = appendPosts(result);
  // "Daha fazla yükle" sonrası klavye odağı yeni gelen ilk gönderiye geçer
  firstNew?.querySelector("a")?.focus();
}

function drawFirstPage(tab, result) {
  state.firstPage = JSON.stringify(result);
  if (result.items.length === 0) {
    replaceChildren(panelEl, emptyState(tab));
    return;
  }
  // Sekmenin neyi gösterdiğini açıklayan kısa not (ör. arkadaş akışında başka hobilerin etiketleri görünebilir)
  const note = tab.hobby
    ? `${tab.hobby.name} hobisini seçen herkesin paylaşımları.`
    : "Arkadaşlarının tüm hobilerdeki paylaşımları.";
  replaceChildren(panelEl, h("p", { class: "tab-note" }, note), h("ul", { class: "post-list", role: "list" }));
  appendPosts(result);
}

/** Gönderileri listeye ekler, altına "daha fazla" ya da akış sonunu koyar; eklenen ilk gönderiyi döndürür. */
function appendPosts(result) {
  const list = panelEl.querySelector(".post-list");
  const firstNew = result.items.length ? renderPostItems(list, result.items) : null;

  panelEl.querySelector(".feed-more")?.remove();
  panelEl.querySelector(".feed-end")?.remove();
  panelEl.append(result.has_more ? loadMoreButton() : feedEnd());
  return firstNew;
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

// Akış sonu simgesi: ortak simge setindeki hobi simgesi (Arkadaşlarım için iki kişi)
function endIcon(slug) {
  return hobbyIcon(slug ?? "arkadaslar", { size: 40, className: "feed-end__icon" });
}
