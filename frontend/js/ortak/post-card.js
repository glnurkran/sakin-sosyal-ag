/*
  Gönderi kartı: Akış, Profil ve Gönderi detayı ekranlarında aynı kart kullanılır.
  - Üst satır: avatar, ad, zaman (detaya bağlantı), hobi etiketi (simgeli), "⋯" menüsü
  - "⋯" menüsü: kendi gönderinde Düzenle / Sil; başkasınınkinde Şikayet et / Bağlantıyı kopyala
  - Tepkiler simgeli düğmeler; aynı tepkiye ikinci kez basmak geri alır, başkasına basmak değiştirir
  - Tepki sayıları yalnızca gönderi sahibine gösterilir (sunucu da başkasına göndermez)
  - Yorum bağlantısı yalnızca yorum yazabilenlere (sahibi ve arkadaşları) gösterilir
  - Kullanıcı metni textContent ile basılır
*/

import { createReport, deletePost, getPost, removeReaction, setReaction } from "../api.js";
import { renderAvatar } from "./avatar.js";
import { confirmDialog } from "./dialog.js";
import { h } from "./dom.js";
import { fullDate, REACTIONS, relativeTime } from "./format.js";
import { hobbyIcon, icon } from "./icons.js";

const REACTION_ICONS = { onerdim: "thumb-up", ilham_aldim: "bulb", denemek_istiyorum: "bookmark" };

/**
 * options.showDetailLink: kart detay sayfasında değilse true (zaman ve yorum bağlantıları detaya gider)
 * options.onReactionChange: tepki değişince çağrılır (detay sayfası "kimler tepki verdi"yi yeniler)
 */
export function renderPostCard(post, { showDetailLink = true, onReactionChange } = {}) {
  const card = h("article", { class: "post-card", dataset: { postId: post.id } });
  fillCard(card, post, { showDetailLink, onReactionChange });
  return card;
}

function fillCard(card, post, options) {
  const author = post.author;
  const profileHref = `profil.html?u=${encodeURIComponent(author.username)}`;
  const detailHref = `gonderi.html?id=${post.id}`;

  const time = h("time", { datetime: post.created_at, title: fullDate(post.created_at) }, relativeTime(post.created_at));

  const header = h("header", { class: "post-card__header" },
    renderAvatar(author),
    h("div", { class: "post-card__meta" },
      h("a", { class: "post-card__author", href: profileHref }, author.name),
      h("span", { class: "post-card__sub" },
        `@${author.username} · `,
        options.showDetailLink ? h("a", { class: "post-card__time", href: detailHref }, time) : time,
        post.is_edited ? [" · ", h("span", { class: "post-card__edited" }, "düzenlendi")] : null,
      ),
    ),
    h("span", { class: "hobby-chip hobby-chip--icon" }, hobbyIcon(post.hobby.slug), post.hobby.name),
    renderMenu(card, post, options),
  );

  const content = h("p", { class: "post-card__content" }, post.content);

  const summary = post.is_mine && post.reaction_counts
    ? h("p", { class: "reaction-summary" },
        REACTIONS.map((r, i) => [i > 0 ? " · " : "", `${r.label} `, h("strong", {}, String(post.reaction_counts[r.type]))]),
        " — bu sayıları yalnızca sen görüyorsun.",
        options.showDetailLink ? [" ", h("a", { href: detailHref }, "Kimlerin verdiğini gör")] : null,
      )
    : null;

  const reactionButtons = REACTIONS.map((r) =>
    h("button", {
      class: "reaction",
      type: "button",
      title: r.label,
      "aria-pressed": post.my_reaction === r.type ? "true" : "false",
      onClick: () => onReactionClick(card, post, r.type, options),
    },
      icon(REACTION_ICONS[r.type], { size: 16 }),
      h("span", { class: "reaction__label" }, r.label),
    ),
  );

  // Yorum bağlantısı yalnızca yorum yazabilenlere; arkadaş olmayan zamana basarak detayı açabilir
  const commentLink = options.showDetailLink && post.can_comment
    ? h("a", { class: "post-card__comment", href: `${detailHref}#comments-root` }, icon("message", { size: 16 }), "Yorumlar")
    : null;

  const footer = h("footer", { class: "post-card__footer" },
    h("div", { class: "reactions", role: "group", "aria-label": "Tepki ver" }, reactionButtons),
    commentLink,
  );

  const status = h("p", { class: "reaction-status", role: "status" });

  card.replaceChildren(header, content, summary ?? "", footer, status);
}

/* "⋯" menüsü ------------------------------------------------------------------ */

function renderMenu(card, post, options) {
  const wrapper = h("div", { class: "post-menu" });
  const toggle = h("button", {
    class: "post-menu__toggle",
    type: "button",
    "aria-label": "Gönderi seçenekleri",
    "aria-haspopup": "menu",
    "aria-expanded": "false",
  }, icon("dots", { size: 18 }));

  const item = (label, iconName, onSelect, { href, danger = false } = {}) => {
    const attrs = { class: danger ? "post-menu__item post-menu__item--danger" : "post-menu__item", role: "menuitem", tabindex: "-1" };
    const el = href ? h("a", { ...attrs, href }) : h("button", { ...attrs, type: "button" });
    el.append(icon(iconName, { size: 16 }), label);
    if (!href) el.addEventListener("click", () => { close(); onSelect(); });
    return el;
  };

  const items = post.is_mine
    ? [
        item("Düzenle", "edit", null, { href: `gonderi-yaz.html?id=${post.id}` }),
        item("Sil", "trash", () => removePost(card, post, options), { danger: true }),
      ]
    : [
        item("Bağlantıyı kopyala", "link", () => copyLink(card, post)),
        item("Şikayet et", "flag", () => reportPost(card, post)),
      ];

  const menu = h("div", { class: "post-menu__list", role: "menu", "aria-label": "Gönderi seçenekleri", hidden: true }, items);

  const open = () => {
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    items[0].focus();
    document.addEventListener("click", onOutside, true);
  };
  const close = ({ focusToggle = false } = {}) => {
    if (menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", onOutside, true);
    if (focusToggle) toggle.focus();
  };
  const onOutside = (event) => {
    if (!wrapper.contains(event.target)) close();
  };

  toggle.addEventListener("click", () => (menu.hidden ? open() : close()));

  // Klavye: Esc kapatır, yukarı/aşağı ok seçenekler arasında gezer, Tab menüden çıkar
  menu.addEventListener("keydown", (event) => {
    const index = items.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); close({ focusToggle: true }); }
    else if (event.key === "ArrowDown") { event.preventDefault(); items[(index + 1) % items.length].focus(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); items[(index - 1 + items.length) % items.length].focus(); }
    else if (event.key === "Tab") close();
  });

  wrapper.append(toggle, menu);
  return wrapper;
}

async function removePost(card, post, options) {
  const ok = await confirmDialog({
    title: "Gönderi silinsin mi?",
    message: "Gönderin, ona verilen tepkiler ve yorumlar silinir. Bu işlem geri alınamaz. Bugünkü paylaşım hakkın geri gelir.",
    confirmLabel: "Sil",
    tone: "danger",
  });
  if (!ok) return;
  try {
    await deletePost(post.id);
  } catch (err) {
    showCardError(card, err.message);
    return;
  }
  // Detay sayfasındaysa akışa dön; listedeyse kartı kaldır ve haber ver (akış günlük hakkı yeniler)
  if (!options.showDetailLink) {
    location.href = "akis.html";
    return;
  }
  (card.closest("li") ?? card).remove();
  window.dispatchEvent(new CustomEvent("sakin:post-deleted", { detail: { id: post.id } }));
}

async function reportPost(card, post) {
  const ok = await confirmDialog({
    title: "Bu gönderiyi şikayet et",
    message: "Uygunsuz bulduğun gönderiyi şikayet edersen kayda alınır. Gönderinin sahibine kimin şikayet ettiği söylenmez.",
    confirmLabel: "Şikayet et",
  });
  if (!ok) return;
  try {
    await createReport({ post_id: post.id, reason: "" });
    showCardStatus(card, "Teşekkürler, şikayetin kaydedildi.");
  } catch (err) {
    showCardError(card, err.message);
  }
}

async function copyLink(card, post) {
  const url = new URL(`gonderi.html?id=${post.id}`, location.href).href;
  try {
    await navigator.clipboard.writeText(url);
    showCardStatus(card, "Bağlantı kopyalandı.");
  } catch {
    showCardStatus(card, `Bağlantı: ${url}`);
  }
}

/* Tepkiler -------------------------------------------------------------------- */

async function onReactionClick(card, post, type, options) {
  const buttons = card.querySelectorAll(".reaction");
  const previous = post.my_reaction;
  const next = previous === type ? null : type;

  // Hemen göster, sunucu hata verirse geri al
  buttons.forEach((b) => { b.disabled = true; });
  setPressed(buttons, next);

  try {
    if (next) await setReaction(post.id, next);
    else await removeReaction(post.id);
    post.my_reaction = next;
    // Kendi gönderimde sayılar değişti: güncel hâlini al
    if (post.is_mine) fillCard(card, await getPost(post.id), options);
    showReactionStatus(card, previous, next, post.is_mine);
    options.onReactionChange?.();
  } catch (err) {
    setPressed(buttons, previous);
    showCardError(card, err.message);
  } finally {
    card.querySelectorAll(".reaction").forEach((b) => { b.disabled = false; });
  }
}

// Tepki verildiğinde, değiştiğinde veya geri alındığında kısa, sakin bir onay yazısı
function showReactionStatus(card, previous, next, isMine) {
  const label = (type) => REACTIONS.find((r) => r.type === type)?.label;
  let text;
  if (!next) text = "Tepkin geri alındı.";
  else if (previous) text = `Tepkin “${label(next)}” olarak değişti.`;
  else text = `Tepkin: ${label(next)}.`;
  if (next && !isMine) text += " Bunu yalnızca gönderinin sahibi görür.";
  showCardStatus(card, text);
}

function showCardStatus(card, text) {
  const status = card.querySelector(".reaction-status");
  if (!status) return;
  status.textContent = text;
  clearTimeout(status.hideTimer);
  status.hideTimer = setTimeout(() => { status.textContent = ""; }, 4000);
}

function setPressed(buttons, type) {
  buttons.forEach((b, i) => b.setAttribute("aria-pressed", REACTIONS[i].type === type ? "true" : "false"));
}

function showCardError(card, message) {
  card.querySelector(".post-card__error")?.remove();
  const error = h("p", { class: "notice notice--error post-card__error", role: "alert" }, message);
  card.append(error);
  setTimeout(() => error.remove(), 5000);
}
