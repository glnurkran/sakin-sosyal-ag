/*
  Gönderi detayı ekranı: gonderi.html?id=42
  - Gönderi kartı (tepkiler; sahibiyse tepki sayıları). Düzenle / Sil / Şikayet et kartın "⋯" menüsünde
  - Sahibiyse: "Kimler tepki verdi" listesi
  - Yorumlar yalnızca gönderi sahibi ve arkadaşlarına açık; kişi yalnızca kendi yorumunu düzenler ve siler
*/

import { createComment, deleteComment, getComments, getPost, getReactions, updateComment } from "../api.js";
import { renderUserRow } from "../ortak/user-row.js";
import { confirmDialog } from "../ortak/dialog.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { renderAvatar } from "../ortak/avatar.js";
import { fullDate, relativeTime } from "../ortak/format.js";
import { renderHeader } from "../ortak/header.js";
import { renderPostCard } from "../ortak/post-card.js";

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

  let post;
  try {
    post = await getPost(postId);
  } catch (err) {
    if (err.status === 401) location.href = "index.html";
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

  const verb = { onerdim: "önerdi", ilham_aldim: "ilham aldı", denemek_istiyorum: "denemek istiyor" };
  replaceChildren(box,
    title,
    h("ul", { class: "user-list", role: "list" },
      reactions.map((r) => renderUserRow(r.user, { detail: `${verb[r.type]} · ${relativeTime(r.created_at)}` })),
    ),
    h("p", { class: "field__hint list-footer" }, "Bu listeyi yalnızca sen görüyorsun."),
  );
}

/* Yorumlar ------------------------------------------------------------------ */

async function renderComments(post) {
  const title = h("h2", { class: "card__title", id: "comments-title" }, "Yorumlar");

  if (!post.can_comment) {
    replaceChildren(commentsRoot,
      h("div", { class: "card stack" },
        title,
        h("p", { class: "notice notice--info" }, "Yorumlar yalnızca arkadaşlara açık."),
        h("p", { class: "field__hint" }, "Bu gönderiye yine de tepki verebilirsin."),
      ),
    );
    return;
  }

  const list = h("ul", { class: "comment-list", role: "list" });
  const card = h("div", { class: "card stack" }, title, list, commentForm(post, list));
  replaceChildren(commentsRoot, card);

  try {
    const comments = await getComments(post.id);
    if (comments.length === 0) list.append(emptyComments());
    comments.forEach((c) => list.append(commentItem(c)));
  } catch (err) {
    list.replaceWith(errorNotice(err.message));
  }
}

function emptyComments() {
  return h("li", { class: "comment-list__empty muted" }, "Henüz yorum yok.");
}

function commentMeta(comment) {
  return h("p", { class: "comment__meta" },
    h("a", { class: "comment__author", href: `profil.html?u=${encodeURIComponent(comment.author.username)}` }, comment.author.name),
    " · ",
    h("time", { datetime: comment.created_at, title: fullDate(comment.created_at) }, relativeTime(comment.created_at)),
    comment.is_edited ? " · düzenlendi" : null,
  );
}

function commentItem(comment) {
  const body = h("div", { class: "comment__body" },
    commentMeta(comment),
    h("p", { class: "comment__text" }, comment.content),
  );
  const item = h("li", { class: "comment", dataset: { commentId: comment.id } }, renderAvatar(comment.author), body);

  if (comment.is_mine) {
    const edit = h("button", { class: "comment__action", type: "button", "aria-label": "Yorumunu düzenle" }, "Düzenle");
    edit.addEventListener("click", () => openCommentEditor(comment, item, body, actions));
    const remove = h("button", { class: "comment__action", type: "button", "aria-label": "Yorumunu sil" }, "Sil");
    remove.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Yorumun silinsin mi?",
        message: "Bu işlem geri alınamaz.",
        confirmLabel: "Sil",
        tone: "danger",
      });
      if (!ok) return;
      remove.disabled = true;
      try {
        await deleteComment(comment.id);
        const list = item.parentElement;
        item.remove();
        if (list && !list.querySelector(".comment")) list.append(emptyComments());
      } catch (err) {
        remove.disabled = false;
        item.querySelector(".comment__body").append(errorNotice(err.message));
      }
    });
    const actions = h("div", { class: "comment__actions" }, edit, remove);
    item.append(actions);
  }
  return item;
}

// Yorum yerinde düzenlenir: metin kutuya dönüşür; Kaydet sunucuya gönderir, Vazgeç eski hâline döndürür.
function openCommentEditor(comment, item, body, actions) {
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
    h("div", { class: "form-actions" }, error, h("div", { class: "form-actions__buttons" }, counter, cancel, save)),
  );

  const close = () => {
    replaceChildren(body, commentMeta(comment), h("p", { class: "comment__text" }, comment.content));
    actions.hidden = false;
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
  actions.hidden = true;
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
    h("div", { class: "form-actions" }, error, h("div", { class: "form-actions__buttons" }, counter, submit)),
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
      list.append(commentItem(comment));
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
