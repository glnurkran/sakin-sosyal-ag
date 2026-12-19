/*
  Gönderi detayı ekranı: gonderi.html?id=42
  - Gönderi kartı (tepkiler; sahibiyse tepki sayıları). Düzenle / Sil / Şikayet et kartın "⋯" menüsünde
  - Sahibiyse: "Kimler tepki verdi" listesi
  - Yorumlar yalnızca gönderi sahibi ve arkadaşlarına açık; kişi yalnızca kendi yorumunu düzenler,
    kendi yorumunu ve kendi gönderisindeki bütün yorumları silebilir
  - Arkadaş değilse yorumların yerinde gönderi sahibine istek gönderme satırı çıkar
  - Yorumlara yanıt (tek seviye: yanıtlar en üstteki yorumun altında toplanır) ve beğeni;
    beğeni sayısını yalnızca yorumun sahibi görür
  - Adres #comment-12 ile açılırsa o yoruma kaydırılır ve kısa süre vurgulanır (bildirimlerden gelince)
*/

import {
  createComment, deleteComment, getComments, getPost, getProfile, getReactions, likeComment, unlikeComment, updateComment,
} from "../api.js";
import { renderUserCard, renderUserRow } from "../ortak/user-row.js";
import { confirmDialog } from "../ortak/dialog.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderAvatar } from "../ortak/avatar.js";
import { fullDate, REACTIONS, relativeTime } from "../ortak/format.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { emojiButton } from "../ortak/emoji-picker.js";
import { icon } from "../ortak/icons.js";
import { linkedText } from "../ortak/linkify.js";
import { REACTION_ICONS, renderPostCard } from "../ortak/post-card.js";
import { goToLogin } from "../ortak/return-to.js";

const MAX_COMMENT = 300;

const postId = Number(new URLSearchParams(location.search).get("id"));
const postRoot = document.getElementById("post-root");
const commentsRoot = document.getElementById("comments-root");

init();

async function init() {
  renderHeader(null);

  if (!postId) {
    replaceChildren(postRoot, notFound());
    return;
  }

  showSkeleton(postRoot, "posts");
  let post;
  try {
    post = await getPost(postId);
  } catch (err) {
    if (err.status === 401) goToLogin();
    else replaceChildren(postRoot, err.status === 404 ? notFound() : errorNotice(err.message));
    return;
  }

  document.title = `${post.author.name} · Sakin Sosyal Ağ`;

  // Gönderi sahibi kimin hangi tepkiyi verdiğini görür; başkalarına bu bölüm hiç çizilmez
  const reactionsBox = post.is_mine ? h("div", { class: "card card--compact" }) : null;
  const card = renderPostCard(post, {
    showDetailLink: false,
    onReactionChange: reactionsBox ? () => renderReactions(post, reactionsBox) : undefined,
  });
  replaceChildren(postRoot, card, reactionsBox);
  if (reactionsBox) renderReactions(post, reactionsBox);
  renderComments(post);
}

/* Kimler tepki verdi (yalnızca sahibi) ---------------------------------------- */

async function renderReactions(post, box) {
  const title = h("h2", { class: "card__title" }, "Kimler tepki verdi");
  let reactions;
  try {
    reactions = await getReactions(post.id);
  } catch (err) {
    replaceChildren(box, title, errorNotice(err.message));
    return;
  }

  if (reactions.length === 0) {
    replaceChildren(box, title, h("p", { class: "muted list-empty" }, "Henüz tepki yok."));
    return;
  }

  replaceChildren(box,
    title,
    h("ul", { class: "user-list", role: "list" },
      reactions.map((r) => renderUserRow(r.user, { detail: relativeTime(r.created_at), actions: [reactionChip(r.type)] })),
    ),
    h("p", { class: "field__hint list-footer" }, "Bu listeyi yalnızca sen görüyorsun."),
  );
}

/** Tepki türü etiketi: simge + ad, adaçayı zeminli (ör. "Önerdim"). */
function reactionChip(type) {
  const label = REACTIONS.find((r) => r.type === type)?.label ?? type;
  return h("span", { class: `reaction-chip reaction-chip--${type}` }, icon(REACTION_ICONS[type], { size: 15 }), label);
}

/* Yorumlar ------------------------------------------------------------------ */

async function renderComments(post) {
  const title = h("h2", { class: "card__title", id: "comments-title" }, "Yorumlar");

  if (!post.can_comment) {
    replaceChildren(commentsRoot,
      h("div", { class: "card stack" },
        title,
        h("p", { class: "notice notice--info" }, "Yorumlar yalnızca arkadaşlara açık."),
        h("p", { class: "field__hint" }, "Arkadaş olursanız yorumları görüp yazabilirsin. Tepkini şimdi de verebilirsin."),
        h("ul", { class: "user-list", role: "list", id: "comments-friend" }),
      ),
    );
    renderFriendRow(post);
    return;
  }

  const list = h("ul", { class: "comment-list", role: "list" });
  const card = h("div", { class: "card stack" }, title, list, commentForm(post, list));
  replaceChildren(commentsRoot, card);

  try {
    const comments = await getComments(post.id);
    if (comments.length === 0) list.append(emptyComments());
    // Yanıtlar en üstteki yorumlarının altında, eskiden yeniye
    const replies = new Map();
    for (const c of comments) {
      if (c.parent_id) replies.set(c.parent_id, [...(replies.get(c.parent_id) ?? []), c]);
    }
    comments.filter((c) => !c.parent_id).forEach((c) => list.append(threadItem(post, c, replies.get(c.id) ?? [])));
    focusCommentFromHash();
  } catch (err) {
    list.replaceWith(errorNotice(err.message));
  }
}

/** Kilitli yorumların altında gönderi sahibi ve arkadaşlık düğmesi; arkadaş olununca yorumlar açılır. */
async function renderFriendRow(post) {
  let profile;
  try {
    profile = await getProfile(post.author.username);
  } catch {
    return; // düğme gelmezse kişi yine profilden istek gönderebilir
  }
  const onChange = async ({ status }) => {
    if (status !== "arkadas") return;
    const fresh = await getPost(post.id).catch(() => null);
    if (fresh?.can_comment) renderComments(fresh);
  };
  document.getElementById("comments-friend")?.append(renderUserCard({
    user: post.author,
    common_hobbies: profile.common_hobbies,
    friendship: profile.friendship,
  }, { onChange }));
}

function emptyComments() {
  return h("li", { class: "comment-list__empty muted" }, "Henüz yorum yok.");
}

/** Bildirimden gelindiyse (#comment-12) o yoruma kaydırır ve birkaç saniye vurgular. */
function focusCommentFromHash() {
  const match = /^#comment-(\d+)$/.exec(location.hash);
  const target = match && document.getElementById(`comment-${match[1]}`);
  if (!target) return;
  target.scrollIntoView({ block: "center" });
  target.classList.add("is-highlighted");
  setTimeout(() => target.classList.remove("is-highlighted"), 3000);
}

/** Bir yorum ve altındaki yanıtlar: en üstteki yorum, yanıt listesi ve yanıt yazma yeri. */
function threadItem(post, comment, replies) {
  const repliesList = h("ul", { class: "comment-replies", role: "list" });
  const replySlot = h("div", { class: "comment-reply-slot" });
  const thread = h("li", { class: "comment-thread" });
  thread.append(commentItem(post, comment, thread), repliesList, replySlot);
  replies.forEach((r) => repliesList.append(h("li", {}, commentItem(post, r, thread))));
  return thread;
}

function commentMeta(comment) {
  return h("p", { class: "comment__meta" },
    h("a", { class: "comment__author", href: `profil.html?u=${encodeURIComponent(comment.author.username)}` }, comment.author.name),
    comment.parent_id && comment.reply_to
      ? [" · ", h("span", { class: "comment__reply-to" },
          icon("reply", { size: 12 }),
          h("span", { class: "visually-hidden" }, "yanıtladığı kişi: "),
          comment.reply_to.name)]
      : null,
    " · ",
    h("time", { datetime: comment.created_at, title: fullDate(comment.created_at) }, relativeTime(comment.created_at)),
    comment.is_edited ? " · düzenlendi" : null,
  );
}

function commentBody(comment) {
  return [commentMeta(comment), h("p", { class: "comment__text" }, linkedText(comment.content))];
}

/** Beğeni düğmesi: kalp simgesi; sayı yalnızca yorumun sahibine görünür. */
function likeButton(comment) {
  const button = h("button", { class: "comment__action comment__like", type: "button" });
  const render = () => {
    button.setAttribute("aria-pressed", comment.liked_by_me ? "true" : "false");
    button.classList.toggle("is-liked", comment.liked_by_me);
    const count = comment.is_mine && comment.like_count > 0 ? ` ${comment.like_count}` : "";
    replaceChildren(button,
      icon("heart", { size: 14 }),
      h("span", {}, comment.liked_by_me ? "Beğendin" : "Beğen"),
      count ? h("span", { class: "comment__like-count", title: "Beğeni sayısını yalnızca sen görüyorsun" }, count) : null,
    );
  };
  button.addEventListener("click", async () => {
    const before = { liked_by_me: comment.liked_by_me, like_count: comment.like_count };
    comment.liked_by_me = !comment.liked_by_me; // hemen göster, sunucu yanıtıyla düzelt
    if (comment.is_mine) comment.like_count += comment.liked_by_me ? 1 : -1;
    render();
    button.disabled = true;
    try {
      const updated = await (comment.liked_by_me ? likeComment(comment.id) : unlikeComment(comment.id));
      comment.liked_by_me = updated.liked_by_me;
      comment.like_count = updated.like_count;
    } catch {
      Object.assign(comment, before);
    } finally {
      button.disabled = false;
      render();
    }
  });
  render();
  return button;
}

function commentItem(post, comment, thread) {
  const body = h("div", { class: "comment__body" }, commentBody(comment));
  const reply = h("button", { class: "comment__action", type: "button" }, icon("reply", { size: 14 }), h("span", {}, "Yanıtla"));
  reply.addEventListener("click", () => openReplyForm(post, comment, thread));
  const footer = h("div", { class: "comment__footer" }, likeButton(comment), reply);
  const item = h("div", { class: "comment", id: `comment-${comment.id}`, dataset: { commentId: comment.id } },
    renderAvatar(comment.author),
    h("div", { class: "comment__main" }, body, footer),
  );

  if (comment.is_mine) {
    const edit = h("button", { class: "comment__action", type: "button", "aria-label": "Yorumunu düzenle" }, "Düzenle");
    edit.addEventListener("click", () => openCommentEditor(comment, body, footer));
    footer.append(edit);
  }
  // Yorumu yazan da, gönderinin sahibi de silebilir
  if (comment.is_mine || post.is_mine) {
    const remove = h("button", {
      class: "comment__action",
      type: "button",
      "aria-label": comment.is_mine ? "Yorumunu sil" : `${comment.author.name} adlı kişinin yorumunu sil`,
    }, "Sil");
    remove.addEventListener("click", async () => {
      const isTop = !comment.parent_id;
      const hasReplies = isTop && thread.querySelector(".comment-replies > li");
      const ok = await confirmDialog({
        title: comment.is_mine ? "Yorumun silinsin mi?" : "Bu yorum silinsin mi?",
        message: hasReplies ? "Altındaki yanıtlar da silinecek. Bu işlem geri alınamaz." : "Bu işlem geri alınamaz.",
        confirmLabel: "Sil",
        tone: "danger",
      });
      if (!ok) return;
      remove.disabled = true;
      try {
        await deleteComment(comment.id);
        const list = thread.parentElement;
        if (isTop) thread.remove();
        else item.parentElement.remove();
        if (list && !list.querySelector(".comment")) list.append(emptyComments());
      } catch (err) {
        remove.disabled = false;
        body.append(errorNotice(err.message));
      }
    });
    footer.append(remove);
  }
  return item;
}

// Yanıt yazma kutusu: yorum dizisinin altında açılır; aynı dizide ikinci kez basılınca hedef değişir.
function openReplyForm(post, target, thread) {
  const slot = thread.querySelector(".comment-reply-slot");
  const inputId = `reply-input-${thread.querySelector(".comment").dataset.commentId}`;
  const input = h("textarea", { class: "input comment-form__input", id: inputId, rows: "2", placeholder: "Yanıtını yaz…" });
  const counter = h("span", { class: "char-counter" }, `0/${MAX_COMMENT}`);
  const error = h("span", { class: "field__error", role: "alert" });
  const send = h("button", { class: "btn btn--primary btn--small", type: "submit", disabled: true }, "Yanıtla");
  const cancel = h("button", { class: "btn btn--ghost btn--small", type: "button" }, "Vazgeç");

  const update = () => {
    const length = input.value.length;
    counter.textContent = `${length}/${MAX_COMMENT}`;
    counter.className = "char-counter" + (length > MAX_COMMENT ? " char-counter--over" : length >= MAX_COMMENT - 30 ? " char-counter--near" : "");
    send.disabled = input.value.trim().length === 0 || length > MAX_COMMENT;
  };
  const close = () => slot.replaceChildren();

  const form = h("form", { class: "comment-reply-form", novalidate: true },
    h("p", { class: "comment-reply-form__to" },
      icon("reply", { size: 13 }),
      h("label", { for: inputId }, "Yanıtladığın: ", h("strong", {}, target.author.name)),
    ),
    input,
    h("div", { class: "form-actions" }, error, h("div", { class: "form-actions__buttons" }, emojiButton(input), counter, cancel, send)),
  );

  input.addEventListener("input", () => { error.textContent = ""; update(); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) form.requestSubmit();
  });
  cancel.addEventListener("click", close);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    send.disabled = true;
    try {
      const created = await createComment(post.id, input.value.trim(), target.id);
      thread.querySelector(".comment-replies").append(h("li", {}, commentItem(post, created, thread)));
      close();
    } catch (err) {
      error.textContent = err.fields?.content ?? err.fields?.parent_id ?? err.message;
      update();
    }
  });

  slot.replaceChildren(form);
  input.focus();
}

// Yorum yerinde düzenlenir: metin kutuya dönüşür; Kaydet sunucuya gönderir, Vazgeç eski hâline döndürür.
function openCommentEditor(comment, body, footer) {
  const inputId = `comment-edit-${comment.id}`;
  const input = h("textarea", { class: "input comment-form__input", id: inputId, rows: "2" });
  input.value = comment.content;
  const counter = h("span", { class: "char-counter" });
  const error = h("span", { class: "field__error", role: "alert" });
  const save = h("button", { class: "btn btn--primary btn--small", type: "submit" }, "Kaydet");
  const cancel = h("button", { class: "btn btn--ghost btn--small", type: "button" }, "Vazgeç");

  const update = () => {
    const length = input.value.length;
    counter.textContent = `${length}/${MAX_COMMENT}`;
    counter.className = "char-counter" + (length > MAX_COMMENT ? " char-counter--over" : length >= MAX_COMMENT - 30 ? " char-counter--near" : "");
    save.disabled = input.value.trim().length === 0 || length > MAX_COMMENT;
  };

  const form = h("form", { class: "comment-edit", novalidate: true },
    h("label", { class: "visually-hidden", for: inputId }, "Yorumunu düzenle"),
    input,
    h("div", { class: "form-actions" }, error, h("div", { class: "form-actions__buttons" }, emojiButton(input), counter, cancel, save)),
  );

  const close = () => {
    replaceChildren(body, commentBody(comment));
    footer.hidden = false;
  };

  input.addEventListener("input", () => { error.textContent = ""; update(); });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) form.requestSubmit();
  });
  cancel.addEventListener("click", close);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = true;
    try {
      Object.assign(comment, await updateComment(comment.id, input.value.trim()));
      close();
    } catch (err) {
      error.textContent = err.fields?.content ?? err.message;
      update();
    }
  });

  replaceChildren(body, commentMeta(comment), form);
  footer.hidden = true;
  update();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function commentForm(post, list) {
  const input = h("textarea", {
    class: "input comment-form__input",
    id: "comment-input",
    rows: "2",
    placeholder: "Bir yorum yaz…",
    "aria-describedby": "comment-counter comment-error",
  });
  const counter = h("span", { class: "char-counter", id: "comment-counter" }, `0/${MAX_COMMENT}`);
  const error = h("span", { class: "field__error", id: "comment-error", role: "alert" });
  const submit = h("button", { class: "btn btn--primary btn--small", type: "submit", disabled: true }, "Gönder");

  const update = () => {
    const length = input.value.length;
    counter.textContent = `${length}/${MAX_COMMENT}`;
    counter.className = "char-counter" + (length > MAX_COMMENT ? " char-counter--over" : length >= MAX_COMMENT - 30 ? " char-counter--near" : "");
    submit.disabled = input.value.trim().length === 0 || length > MAX_COMMENT;
  };
  input.addEventListener("input", () => {
    error.textContent = "";
    input.removeAttribute("aria-invalid");
    update();
  });

  const form = h("form", { class: "comment-form", novalidate: true },
    h("label", { class: "visually-hidden", for: "comment-input" }, "Yorumun"),
    input,
    h("div", { class: "form-actions" }, error, h("div", { class: "form-actions__buttons" }, emojiButton(input), counter, submit)),
  );

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) form.requestSubmit();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    submit.disabled = true;
    try {
      const comment = await createComment(post.id, input.value.trim());
      list.querySelector(".comment-list__empty")?.remove();
      list.append(threadItem(post, comment, []));
      input.value = "";
      update();
    } catch (err) {
      error.textContent = err.fields?.content ?? err.message;
      input.setAttribute("aria-invalid", "true");
      update();
    }
  });

  return form;
}

/* Durumlar ------------------------------------------------------------------- */

function notFound() {
  return h("div", { class: "empty-state" },
    h("p", { class: "empty-state__title" }, "Bu gönderi bulunamadı."),
    h("p", { class: "empty-state__text" }, "Silinmiş olabilir."),
    h("a", { class: "btn", href: "akis.html" }, "Akışa dön"),
  );
}

function errorNotice(message) {
  return h("p", { class: "notice notice--error", role: "alert" }, message);
}
