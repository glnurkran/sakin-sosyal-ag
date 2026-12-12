/*
  Gönderi kartı: Akış, Profil ve Gönderi detayı ekranlarında aynı kart kullanılır.
  - Tepki sayıları yalnızca gönderi sahibine gösterilir (sunucu da başkasına göndermez).
  - Aynı tepkiye ikinci kez basmak tepkiyi geri alır, başka tepkiye basmak değiştirir.
  - Kullanıcı metni textContent ile basılır.
*/

import { getPost, removeReaction, setReaction } from "../api.js";
import { h } from "./dom.js";
import { renderAvatar } from "./avatar.js";
import { fullDate, REACTIONS, relativeTime } from "./format.js";

export function renderPostCard(post, { showDetailLink = true, onReactionChange } = {}) {
  const card = h("article", { class: "post-card", dataset: { postId: post.id } });
  fillCard(card, post, { showDetailLink, onReactionChange });
  return card;
}

function fillCard(card, post, options) {
  const author = post.author;
  const profileHref = `profil.html?u=${encodeURIComponent(author.username)}`;

  const header = h("header", { class: "post-card__header" },
    renderAvatar(author),
    h("div", { class: "post-card__meta" },
      h("a", { class: "post-card__author", href: profileHref }, author.name),
      h("span", { class: "post-card__sub" },
        `@${author.username} · `,
        h("time", { datetime: post.created_at, title: fullDate(post.created_at) }, relativeTime(post.created_at)),
        post.is_edited ? [" · ", h("span", { class: "post-card__edited" }, "düzenlendi")] : null,
      ),
    ),
    h("span", { class: "hobby-chip" }, post.hobby.name),
  );

  const content = h("p", { class: "post-card__content" }, post.content);

  const summary = post.is_mine && post.reaction_counts
    ? h("p", { class: "reaction-summary" },
        REACTIONS.map((r, i) => [i > 0 ? " · " : "", `${r.label} `, h("strong", {}, String(post.reaction_counts[r.type]))]),
        " — bu sayıları yalnızca sen görüyorsun.",
        options.showDetailLink ? [" ", h("a", { href: `gonderi.html?id=${post.id}` }, "Kimlerin verdiğini gör")] : null,
      )
    : null;

  const reactionButtons = REACTIONS.map((r) =>
    h("button", {
      class: "reaction",
      type: "button",
      "aria-pressed": post.my_reaction === r.type ? "true" : "false",
      onClick: () => onReactionClick(card, post, r.type, options),
    }, r.label),
  );

  const links = [];
  if (post.is_mine) links.push(h("a", { class: "post-card__link", href: `gonderi-yaz.html?id=${post.id}` }, "Düzenle"));
  if (options.showDetailLink) {
    links.push(h("a", { class: "post-card__link", href: `gonderi.html?id=${post.id}` }, post.can_comment ? "Yorumlar" : "Ayrıntı"));
  }

  const footer = h("footer", { class: "post-card__footer" },
    h("div", { class: "reactions", role: "group", "aria-label": "Tepki ver" }, reactionButtons),
    links.length ? h("div", { class: "post-card__links" }, links) : null,
  );

  const reactionStatus = h("p", { class: "reaction-status", role: "status" });

  card.replaceChildren(header, content, summary ?? "", footer, reactionStatus);
}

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
