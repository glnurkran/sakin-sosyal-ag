/*
  Gönderi kartı: Akış, Profil ve Gönderi detayı ekranlarında aynı kart kullanılır.
  - Üst satır: avatar, ad, zaman (detaya bağlantı), hobi etiketi (simgeli), "⋯" menüsü
  - "⋯" menüsü: kendi gönderinde Düzenle / Sil; başkasınınkinde Kaydet / Bağlantıyı kopyala / Şikayet et
  - Tepkiler simgeli düğmeler; aynı tepkiye ikinci kez basmak geri alır, başkasına basmak değiştirir
  - Tepki sayıları yalnızca gönderi sahibine gösterilir (sunucu da başkasına göndermez)
  - Yorum bağlantısı yalnızca yorum yazabilenlere (sahibi ve arkadaşları) gösterilir
  - Fotoğraflar (en fazla 4) metnin altında; akışta kareler hâlinde kırpılır, detayda hepsi tam görünür
  - Metindeki bağlantılar tıklanır; Spotify bağlantısı kart olarak görünür (linkify.js)
  - Kullanıcı metni textContent ile basılır
*/

import { createReport, deletePost, getPost, removeReaction, savePost, setReaction, unsavePost } from "../api.js";
import { renderAvatar } from "./avatar.js";
import { confirmDialog } from "./dialog.js";
import { h } from "./dom.js";
import { fullDate, REACTIONS, relativeTime } from "./format.js";
import { hobbyIcon, icon } from "./icons.js";
import { linkedText, renderLinkCard } from "./linkify.js";
import { createMenu } from "./menu.js";

export const REACTION_ICONS = { onerdim: "thumb-up", ilham_aldim: "bulb", denemek_istiyorum: "bookmark" };
// Yalnızca http(s) bağlantıları ve tarayıcıda hazırlanan görsel verisi gösterilir (avatar.js ile aynı kural)
const SAFE_IMAGE = /^(https?:\/\/|data:image\/(jpeg|png|webp);base64,|\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$)/i;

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

  const linkCard = renderLinkCard(post.link);
  const text = linkedText(post.content, linkCard ? post.link : null);
  const content = text.length ? h("p", { class: "post-card__content" }, text) : null; // yalnızca şarkı paylaşıldıysa yazı yok

  // Fotoğraflar: akışta 1–4 karelik kırpılmış düzen (detaya bağlantı), detayda hepsi alt alta ve tam
  const sources = (post.images ?? (post.image_url ? [post.image_url] : [])).filter((src) => SAFE_IMAGE.test(src));
  const images = sources.map((src, index) => h("img", {
    class: options.showDetailLink ? "post-card__image" : "post-card__image post-card__image--full",
    src,
    alt: sources.length > 1
      ? `${author.name} adlı kişinin gönderisindeki fotoğraf (${index + 1}/${sources.length})`
      : `${author.name} adlı kişinin gönderisindeki fotoğraf`,
    loading: "lazy",
    decoding: "async",
  }));
  const media = !images.length ? null : options.showDetailLink
    ? h("a", { class: `post-card__media post-card__gallery post-card__gallery--${images.length}`, href: detailHref, "aria-label": "Gönderiyi aç" }, images)
    : h("div", { class: "post-card__photos" }, images);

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

  // Yorum bağlantısı yalnızca yorum yazabilenlere; arkadaş olmayan zamana basarak detayı açabilir.
  // Kendi gönderine son bakışından sonra yorum geldiyse bağlantı yeşil "Yeni yorum var" olur (sayı yok).
  const commentLink = options.showDetailLink && post.can_comment
    ? h("a", {
        class: post.has_new_comments ? "post-card__comment post-card__comment--new" : "post-card__comment",
        href: `${detailHref}#comments-root`,
      }, icon("message", { size: 16 }), post.has_new_comments ? "Yeni yorum var" : "Yorumlar")
    : null;

  const footer = h("footer", { class: "post-card__footer" },
    h("div", { class: "reactions", role: "group", "aria-label": "Tepki ver" }, reactionButtons),
    commentLink,
  );

  const status = h("p", { class: "reaction-status", role: "status" });

  card.replaceChildren(header, content ?? "", linkCard ?? "", media ?? "", summary ?? "", footer, status);
}

/* "⋯" menüsü ------------------------------------------------------------------ */

function renderMenu(card, post, options) {
  const items = post.is_mine
    ? [
        { label: "Düzenle", icon: "edit", href: `gonderi-yaz.html?id=${post.id}` },
        { label: "Sil", icon: "trash", danger: true, onSelect: () => removePost(card, post, options) },
      ]
    : [
        post.is_saved
          ? { label: "Kaydedilenlerden çıkar", icon: "save", onSelect: () => toggleSaved(card, post, options) }
          : { label: "Kaydet", icon: "save", onSelect: () => toggleSaved(card, post, options) },
        { label: "Bağlantıyı kopyala", icon: "link", onSelect: () => copyLink(card, post) },
        { label: "Şikayet et", icon: "flag", onSelect: () => reportPost(card, post) },
      ];
  return createMenu({ toggleContent: icon("dots", { size: 18 }), label: "Gönderi seçenekleri", items });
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

// "Sonra okuyacağım": kaydedilenler yalnızca kişinin kendisine görünür (kaydedilenler.html)
async function toggleSaved(card, post, options) {
  const next = !post.is_saved;
  try {
    if (next) await savePost(post.id);
    else await unsavePost(post.id);
  } catch (err) {
    showCardError(card, err.message);
    return;
  }
  post.is_saved = next;
  fillCard(card, post, options);
  showCardStatus(card, next
    ? "Kaydedildi. Profilindeki “Kaydettiklerin” bölümünde bulabilirsin."
    : "Kaydedilenlerden çıkarıldı.");
  window.dispatchEvent(new CustomEvent("sakin:post-saved", { detail: { id: post.id, is_saved: next } }));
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
  if (next === "denemek_istiyorum") text += " Profilindeki “Denemek istediklerin” listene eklendi.";
  if (next && !isMine) text += " Tepkini yalnızca gönderinin sahibi görür.";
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
