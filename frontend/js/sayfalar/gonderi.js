/*
  Gönderi detayı ekranı: gonderi.html?id=42
  - Gönderi kartı (tepkiler; sahibiyse tepki sayıları)
  - Sahibiyse: Düzenle ve Sil. Başkasınınsa: Şikayet et
  - Yorumlar yalnızca gönderi sahibi ve arkadaşlarına açık; kişi yalnızca kendi yorumunu siler
*/

import { createComment, createReport, deleteComment, deletePost, getComments, getPost, getReactions } from "../api.js";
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
  replaceChildren(postRoot, card, postActions(post), reactionsBox);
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

/* Gönderi işlemleri ------------------------------------------------------- */

function postActions(post) {
  const message = h("div", { role: "status" });

  if (post.is_mine) {
    const remove = h("button", { class: "btn btn--small btn--ghost", type: "button" }, "Gönderiyi sil");
    remove.addEventListener("click", async () => {
      const ok = await confirmDialog({
        title: "Gönderi silinsin mi?",
        message: "Gönderin, ona verilen tepkiler ve yorumlar silinir. Bu işlem geri alınamaz. Bugünkü paylaşım hakkın geri gelir.",
        confirmLabel: "Sil",
        tone: "danger",
      });
      if (!ok) return;
      remove.disabled = true;
      try {
        await deletePost(post.id);
        location.href = "akis.html";
      } catch (err) {
        remove.disabled = false;
        replaceChildren(message, errorNotice(err.message));
      }
    });
    return h("div", { class: "post-actions" }, remove, message);
  }

  const report = h("button", { class: "btn btn--small btn--ghost", type: "button" }, "Şikayet et");
  report.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Bu gönderiyi şikayet et",
      message: "Uygunsuz bulduğun gönderiyi şikayet edersen kayda alınır. Gönderinin sahibine kimin şikayet ettiği söylenmez.",
      confirmLabel: "Şikayet et",
    });
    if (!ok) return;
    report.disabled = true;
    try {
      await createReport({ post_id: post.id, reason: "" });
      report.textContent = "Şikayet edildi";
      replaceChildren(message, h("p", { class: "notice notice--info" }, "Teşekkürler, şikayetin kaydedildi."));
    } catch (err) {
      report.disabled = false;
      replaceChildren(message, errorNotice(err.message));
    }
  });
  return h("div", { class: "post-actions" }, report, message);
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

function commentItem(comment) {
  const item = h("li", { class: "comment", dataset: { commentId: comment.id } },
    renderAvatar(comment.author),
    h("div", { class: "comment__body" },
      h("p", { class: "comment__meta" },
        h("a", { class: "comment__author", href: `profil.html?u=${encodeURIComponent(comment.author.username)}` }, comment.author.name),
        " · ",
        h("time", { datetime: comment.created_at, title: fullDate(comment.created_at) }, relativeTime(comment.created_at)),
      ),
      h("p", { class: "comment__text" }, comment.content),
    ),
  );

  if (comment.is_mine) {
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
    item.append(remove);
  }
  return item;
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
