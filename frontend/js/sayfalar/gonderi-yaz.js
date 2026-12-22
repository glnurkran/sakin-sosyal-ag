/*
  Gönderi oluşturma ve düzenleme ekranı
  gonderi-yaz.html            → yeni gönderi (hobi seçimi, günlük hak)
  gonderi-yaz.html?hobi=kitap → yeni gönderi, Kitap seçili gelir
  gonderi-yaz.html?id=42      → 42 numaralı gönderiyi düzenler ("düzenlendi" etiketi çıkar)

  Yeni gönderide yarım kalan yazı saklanır ve geri gelince yerine konur (ortak/draft.js).
  Kurallar sunucuda da uygulanır; burada kullanıcıya erken bilgi vermek için tekrarlanır.
*/

import { emojiButton } from "../ortak/emoji-picker.js";
import { createPost, getMe, getPost, getQuota, updatePost } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { clearDraft, loadDraft, saveDraft } from "../ortak/draft.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { icon } from "../ortak/icons.js";
import { hasSpotifyLink } from "../ortak/linkify.js";
import { ACCEPTED_TYPES, PhotoError, preparePostPhoto } from "../ortak/photo.js";
import { promptFor } from "../ortak/prompts.js";
import { DAILY_LIMIT_MESSAGE, renderQuota } from "../ortak/quota.js";
import { goToLogin } from "../ortak/return-to.js";

const MAX_LENGTH = 500;
const NEAR_LIMIT = 450;

const params = new URLSearchParams(location.search);
const editId = params.get("id") ? Number(params.get("id")) : null;

const root = document.getElementById("composer-root");
const titleEl = document.getElementById("page-title");
const backLink = document.getElementById("back-link");

init();

async function init() {
  renderHeader(editId ? null : "akis");
  showSkeleton(root, "form");

  let me;
  try {
    me = await getMe();
  } catch (err) {
    if (err.status === 401) goToLogin();
    else replaceChildren(root, errorNotice(err.message));
    return;
  }

  if (editId) {
    await initEdit(me);
  } else {
    await initCreate(me);
  }
}

/* Yeni gönderi ---------------------------------------------------------- */

async function initCreate(me) {
  let quota = null;
  try {
    quota = await getQuota();
  } catch {
    /* hak bilgisi alınamazsa form yine açılır, sunucu sınırı yine uygular */
  }

  if (quota && quota.left === 0) {
    replaceChildren(root,
      h("div", { class: "empty-state" },
        h("p", { class: "empty-state__title" }, DAILY_LIMIT_MESSAGE),
        h("p", { class: "empty-state__text" }, "Günde en fazla 2 gönderi paylaşılabiliyor. Bu arada arkadaşlarının paylaşımlarına göz atabilirsin."),
        h("a", { class: "btn", href: "akis.html" }, "Akışa dön"),
      ),
    );
    return;
  }

  const requestedSlug = params.get("hobi");
  const draft = loadDraft(me.id);
  // Önce adresteki hobi (kısayoldan gelindiyse), yoksa taslaktaki
  const selected = me.hobbies.find((hb) => hb.slug === requestedSlug)
    ?? me.hobbies.find((hb) => hb.id === draft?.hobbyId)
    ?? me.hobbies[0];

  renderForm({
    hobbies: me.hobbies,
    selectedHobbyId: selected?.id,
    content: draft?.content ?? "",
    submitLabel: "Paylaş",
    quota,
    restored: Boolean(draft),
    onChange: (values) => saveDraft(me.id, values),
    onSubmit: async ({ content, hobbyId, images }) => {
      const post = await createPost({ content, hobby_id: hobbyId, ...(images.length ? { images } : {}) });
      clearDraft(me.id);
      // Kendi gönderisi "Arkadaşlarım"da görünmediği için hobi sekmesine dönülür
      location.href = `akis.html?sekme=${post.hobby.slug}`;
    },
  });
}

/* Düzenleme --------------------------------------------------------------- */

async function initEdit(me) {
  document.title = "Gönderiyi düzenle · Sakin Sosyal Ağ";
  titleEl.textContent = "Gönderiyi düzenle";
  backLink.href = `gonderi.html?id=${editId}`;
  backLink.textContent = "← Gönderiye dön";

  let post;
  try {
    post = await getPost(editId);
  } catch (err) {
    replaceChildren(root, err.status === 404 ? notFound() : errorNotice(err.message));
    return;
  }

  if (!post.is_mine) {
    replaceChildren(root, errorNotice("Bu gönderiyi yalnızca sahibi düzenleyebilir."));
    return;
  }

  renderForm({
    // Hobiyi sonradan bırakmışsa bile gönderinin kendi hobisi seçenekler arasında kalır
    hobbies: me.hobbies.some((hb) => hb.id === post.hobby.id) ? me.hobbies : [...me.hobbies, post.hobby],
    selectedHobbyId: post.hobby.id,
    content: post.content,
    images: post.images ?? (post.image_url ? [post.image_url] : []),
    submitLabel: "Kaydet",
    hint: "Kaydettiğinde gönderinde küçük bir “düzenlendi” etiketi görünür. Paylaşım zamanı ve sırası değişmez.",
    onSubmit: async ({ content, hobbyId, images }) => {
      await updatePost(editId, { content, hobby_id: hobbyId, images });
      location.href = `gonderi.html?id=${editId}`;
    },
  });
}

/* Form ---------------------------------------------------------------------- */

function renderForm({ hobbies, selectedHobbyId, content, images = [], submitLabel, quota, hint, restored = false, onChange, onSubmit }) {
  const photo = createPhotoField(images);

  const textarea = h("textarea", {
    class: "textarea",
    id: "post-content",
    name: "content",
    rows: "6",
    placeholder: promptFor(hobbies.find((hb) => hb.id === selectedHobbyId)?.slug),
    "aria-describedby": "post-counter post-content-error",
    required: true,
  });
  textarea.value = content;

  const counter = h("span", { class: "char-counter", id: "post-counter", "aria-live": "polite" });
  const contentError = h("span", { class: "field__error", id: "post-content-error" });
  const linkNote = h("p", { class: "field__hint", role: "status" });
  const hobbyError = h("span", { class: "field__error", id: "post-hobby-error" });
  const formError = h("div", { role: "alert" });
  const submit = h("button", { class: "btn btn--primary", type: "submit" }, submitLabel);

  const audience = h("p", { class: "field__hint", id: "post-audience", "aria-live": "polite" });
  const selectedHobby = () => hobbies.find((hb) => hb.id === Number(form.querySelector('input[name="hobby"]:checked')?.value));
  // Gönderiler Sakin'deki herkese açıktır; yazarken bilinsin
  const updateAudience = () => {
    const hobby = selectedHobby();
    audience.textContent = `Gönderini Sakin'deki herkes görebilir: ${hobby ? `${hobby.name} sekmesinde ve ` : ""}profilinde çıkar. Yorumları yalnızca sen ve arkadaşların görür.`;
  };
  const notifyChange = () => onChange?.({ content: textarea.value, hobbyId: selectedHobby()?.id });

  const hobbyOptions = hobbies.map((hobby) => {
    const id = `hobby-${hobby.id}`;
    const input = h("input", { type: "radio", name: "hobby", id, value: hobby.id });
    input.checked = hobby.id === selectedHobbyId;
    // Hobi değişince metin kutusundaki davet cümlesi de o hobiye göre değişir
    input.addEventListener("change", () => {
      textarea.placeholder = promptFor(hobby.slug);
      updateAudience();
      notifyChange();
    });
    return h("li", { class: "hobby-option" }, input, h("label", { for: id }, hobby.name));
  });

  // Yarım kalan yazı geri geldiyse haber ver; istemezse tek dokunuşla temizlenir
  const draftNote = restored
    ? h("div", { class: "notice notice--info draft-note", role: "status" },
        h("span", {}, "Yarım kalan yazın burada."),
        h("button", {
          class: "btn btn--ghost btn--small",
          type: "button",
          onClick: () => {
            textarea.value = "";
            textarea.dispatchEvent(new Event("input"));
            draftNote.remove();
            textarea.focus();
          },
        }, "Taslağı sil"),
      )
    : null;

  const form = h("form", { class: "card stack", novalidate: true },
    draftNote,
    h("div", { class: "field" },
      h("label", { class: "field__label", for: "post-content" }, "Ne paylaşmak istersin?"),
      textarea,
      h("div", { class: "form-actions" }, contentError, h("div", { class: "form-actions__buttons" }, emojiButton(textarea), counter)),
      linkNote,
    ),
    photo.field,
    h("fieldset", { class: "field fieldset" },
      h("legend", { class: "field__label" }, "Hangi hobi?"),
      h("ul", { class: "chip-list", role: "list" }, hobbyOptions),
      hobbyError,
      audience,
    ),
    hint ? h("p", { class: "field__hint" }, hint) : null,
    formError,
    h("div", { class: "form-actions" },
      quota ? renderQuota(quota) : h("span"),
      h("div", { class: "form-actions__buttons" },
        h("a", { class: "btn btn--ghost", href: backLink.getAttribute("href") }, "Vazgeç"),
        submit,
      ),
    ),
  );

  const updateCounter = () => {
    const length = textarea.value.trim().length;
    counter.textContent = `${textarea.value.length}/${MAX_LENGTH}`;
    counter.className = "char-counter"
      + (textarea.value.length > MAX_LENGTH ? " char-counter--over" : textarea.value.length >= NEAR_LIMIT ? " char-counter--near" : "");
    linkNote.textContent = hasSpotifyLink(textarea.value) ? "Spotify bağlantın, paylaşınca adı ve kapağıyla kart olarak görünür." : "";
    submit.disabled = length === 0 || textarea.value.length > MAX_LENGTH;
    if (textarea.value.length > MAX_LENGTH) {
      contentError.textContent = `${textarea.value.length - MAX_LENGTH} karakter fazla. Biraz kısaltabilirsin.`;
      textarea.setAttribute("aria-invalid", "true");
    } else if (contentError.dataset.source !== "server") {
      contentError.textContent = "";
      textarea.removeAttribute("aria-invalid");
    }
  };

  textarea.addEventListener("input", () => {
    delete contentError.dataset.source;
    updateCounter();
    notifyChange();
  });

  // Ctrl/Cmd + Enter ile gönder
  textarea.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) form.requestSubmit();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    replaceChildren(formError);
    hobbyError.textContent = "";

    const hobbyInput = form.querySelector('input[name="hobby"]:checked');
    if (!hobbyInput) {
      hobbyError.textContent = "Gönderi için bir hobi seçmelisin.";
      return;
    }

    submit.disabled = true;
    submit.textContent = "Gönderiliyor…";
    try {
      await onSubmit({ content: textarea.value.trim(), hobbyId: Number(hobbyInput.value), images: photo.value() });
    } catch (err) {
      submit.textContent = submitLabel;
      if (err.code === "VALIDATION" && err.fields) {
        if (err.fields.content) {
          contentError.textContent = err.fields.content;
          contentError.dataset.source = "server";
          textarea.setAttribute("aria-invalid", "true");
        }
        if (err.fields.hobby_id) hobbyError.textContent = err.fields.hobby_id;
        if (err.fields.images || err.fields.image_url) photo.setError(err.fields.images ?? err.fields.image_url);
      } else {
        replaceChildren(formError, errorNotice(err.message, err.code === "DAILY_LIMIT" ? "notice" : "notice notice--error"));
      }
      updateCounter();
    }
  });

  replaceChildren(root, form);
  updateCounter();
  updateAudience();
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
}

/* Fotoğraflar (isteğe bağlı, en fazla 4) ------------------------------------------- */

const MAX_PHOTOS = 4;

// Her görsel tarayıcıda küçültülür (en uzun kenar 1280 px JPEG) ve images listesinde metin olarak gönderilir.
// Düzenlemede var olan fotoğraflar /uploads/… yoluyla listede kalır; çıkarılan fotoğraf listeden düşer.
function createPhotoField(initial) {
  let images = [...initial];
  const fileInput = h("input", { class: "visually-hidden", type: "file", id: "post-photo-file", accept: ACCEPTED_TYPES.join(","), multiple: true });
  const preview = h("ul", { class: "post-photo__grid", role: "list" });
  const chooseLabel = h("label", { class: "btn btn--small", for: "post-photo-file" });
  const error = h("span", { class: "field__error", role: "alert" });
  const status = h("span", { class: "field__hint", role: "status" });

  const render = () => {
    replaceChildren(preview, images.map((src, index) =>
      h("li", { class: "post-photo__item" },
        h("img", { src, alt: `Seçtiğin ${index + 1}. fotoğraf` }),
        h("button", {
          class: "post-photo__remove",
          type: "button",
          "aria-label": `${index + 1}. fotoğrafı kaldır`,
          title: "Kaldır",
          onClick: () => {
            images = images.filter((_, i) => i !== index);
            error.textContent = "";
            render();
            (preview.querySelector(".post-photo__remove") ?? chooseLabel).focus();
          },
        }, icon("x", { size: 16 })),
      )));
    preview.hidden = images.length === 0;
    const left = MAX_PHOTOS - images.length;
    chooseLabel.hidden = left === 0;
    replaceChildren(chooseLabel, icon("image", { size: 16 }), "Fotoğraf ekle");
    // Sınır doluysa ve bunu hata satırı zaten söylüyorsa aynı şey ikinci kez yazılmaz
    status.textContent = left === 0 ? (error.textContent ? "" : `${MAX_PHOTOS} fotoğraf seçildi.`) : images.length ? `${left} fotoğraf daha ekleyebilirsin.` : "";
  };

  fileInput.addEventListener("change", async () => {
    const files = [...fileInput.files];
    fileInput.value = "";
    if (!files.length) return;
    error.textContent = "";
    const room = MAX_PHOTOS - images.length;
    if (files.length > room) error.textContent = `En fazla ${MAX_PHOTOS} fotoğraf ekleyebilirsin; ilk ${room} tanesi eklendi.`;
    chooseLabel.hidden = true;
    for (const [index, file] of files.slice(0, room).entries()) {
      status.textContent = room > 1 ? `Fotoğraflar hazırlanıyor (${index + 1}/${Math.min(files.length, room)})…` : "Fotoğraf hazırlanıyor…";
      try {
        images = [...images, await preparePostPhoto(file)];
      } catch (err) {
        error.textContent = err instanceof PhotoError ? err.message : "Bu görsel açılamadı. Başka bir görsel deneyebilirsin.";
      }
    }
    render();
  });

  render();
  const field = h("div", { class: "field post-photo" },
    h("span", { class: "field__label" }, "Fotoğraf ", h("span", { class: "field__optional" }, `(isteğe bağlı, en fazla ${MAX_PHOTOS})`)),
    preview,
    h("div", { class: "post-photo__actions" }, chooseLabel, fileInput),
    status,
    error,
  );
  return { field, value: () => images, setError: (message) => { error.textContent = message; } };
}

function notFound() {
  return h("div", { class: "empty-state" },
    h("p", { class: "empty-state__title" }, "Bu gönderi bulunamadı."),
    h("p", { class: "empty-state__text" }, "Silinmiş olabilir."),
    h("a", { class: "btn", href: "akis.html" }, "Akışa dön"),
  );
}

function errorNotice(message, className = "notice notice--error") {
  return h("p", { class: className, role: "alert" }, message);
}
