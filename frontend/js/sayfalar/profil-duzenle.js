/*
  Profil düzenleme ekranı: fotoğraf (bilgisayardan seçilir), kapak deseni, ad, kullanıcı adı, hakkında, hobiler (en az 1)
  Hobiler değişince akıştaki hobi sekmeleri de değişir; eski gönderiler silinmez.
  Fotoğraf tarayıcıda 256×256 JPEG olarak küçültülüp photo_url alanında metin olarak gönderilir.
*/

import { getHobbies, getMe, updateMe } from "../api.js";
import { renderAvatar } from "../ortak/avatar.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { createField, createHobbyPicker, showFieldErrors } from "../ortak/form.js";
import { checkName, checkUsername } from "../ortak/validators.js";
import { createCoverPicker } from "../ortak/covers.js";
import { emojiButton } from "../ortak/emoji-picker.js";
import { renderHeader } from "../ortak/header.js";
import { showSkeleton } from "../ortak/skeleton.js";
import { ACCEPTED_TYPES, PhotoError, prepareProfilePhoto } from "../ortak/photo.js";
import { goToLogin } from "../ortak/return-to.js";

const MAX_BIO = 160;
const root = document.getElementById("edit-root");

init();

async function init() {
  renderHeader("profil");
  showSkeleton(root, "form");

  let me;
  let hobbies;
  try {
    [me, hobbies] = await Promise.all([getMe(), getHobbies()]);
  } catch (err) {
    if (err.status === 401) goToLogin();
    else replaceChildren(root, h("p", { class: "notice notice--error", role: "alert" }, err.message));
    return;
  }

  renderForm(me, hobbies);
}

function renderForm(me, hobbies) {
  // Değişmeyen ad ve kullanıcı adı denetlenmez (sunucu da denetlemez; eski kurallarla alınmış olabilir)
  const name = createField({
    name: "name", label: "Adın", value: me.name, autocomplete: "name", maxlength: 50,
    validate: (value) => (value.trim() === me.name ? null : checkName(value)),
  });
  const username = createField({
    name: "username",
    label: "Kullanıcı adı",
    value: me.username,
    autocomplete: "username",
    maxlength: 20,
    autocapitalize: "none",
    spellcheck: "false",
    hint: "3–20 karakter; harfle başlar. Küçük harf (Türkçe karakter olmadan), rakam ve _ kullanabilirsin. Değişirse profil bağlantın da değişir.",
    validate: (value) => (value === me.username ? null : checkUsername(value)),
  });
  username.input.addEventListener("input", () => {
    const cleaned = username.input.value.toLocaleLowerCase("tr-TR").replace(/\s+/g, "");
    if (cleaned !== username.input.value) username.input.value = cleaned;
  }, { capture: true });

  // Hakkında: çok satırlı alan + 160 karakter sayacı
  const bioInput = h("textarea", { class: "input bio-input", id: "bio", name: "bio", rows: "3", "aria-describedby": "bio-counter bio-error", placeholder: "Kendinden kısaca bahset (isteğe bağlı)" });
  bioInput.value = me.bio ?? "";
  const bioCounter = h("span", { class: "char-counter", id: "bio-counter" });
  const bioError = h("span", { class: "field__error", id: "bio-error" });
  const setBioError = (message) => {
    bioError.textContent = message ?? "";
    if (message) bioInput.setAttribute("aria-invalid", "true");
    else bioInput.removeAttribute("aria-invalid");
  };

  // Profil fotoğrafı: bilgisayardan dosya seçilir, tarayıcıda küçültülür
  let photoUrl = me.photo_url ?? null;
  const fileInput = h("input", { class: "visually-hidden", type: "file", id: "photo-file", accept: ACCEPTED_TYPES.join(",") });
  const photoError = h("span", { class: "field__error", role: "alert" });
  const avatarSlot = h("div", { class: "photo-panel__avatar" });
  const removeButton = h("button", { class: "btn btn--small btn--ghost", type: "button" }, "Fotoğrafı kaldır");
  const chooseLabel = h("label", { class: "btn btn--small", for: "photo-file" }, "Fotoğraf seç");

  const updatePreview = () => {
    replaceChildren(avatarSlot, renderAvatar({ id: me.id, name: name.input.value || me.name, photo_url: photoUrl }, { large: true }));
    removeButton.hidden = !photoUrl;
    chooseLabel.textContent = photoUrl ? "Fotoğrafı değiştir" : "Fotoğraf seç";
  };

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = ""; // aynı dosya yeniden seçilebilsin
    if (!file) return;
    photoError.textContent = "";
    chooseLabel.textContent = "Hazırlanıyor…";
    try {
      photoUrl = await prepareProfilePhoto(file);
    } catch (err) {
      photoError.textContent = err instanceof PhotoError ? err.message : "Bu görsel açılamadı. Başka bir görsel deneyebilirsin.";
    }
    updatePreview();
  });
  removeButton.addEventListener("click", () => {
    photoUrl = null;
    photoError.textContent = "";
    updatePreview();
  });
  name.input.addEventListener("input", updatePreview);

  const photoPanel = h("div", { class: "photo-panel" },
    avatarSlot,
    h("div", { class: "photo-panel__body" },
      h("p", { class: "photo-panel__title" }, "Profil fotoğrafı"),
      h("p", { class: "field__hint" }, "İsteğe bağlı. JPG, PNG veya WEBP; fotoğrafın ortadan kare kırpılıp küçültülür. Seçmezsen adının baş harfleri görünür."),
      h("div", { class: "photo-panel__actions" }, chooseLabel, removeButton),
      fileInput,
      photoError,
    ),
  );

  const picker = createHobbyPicker(hobbies, { selectedIds: me.hobbies.map((hb) => hb.id), legend: "Hobilerin" });
  const cover = createCoverPicker(me.cover);
  const formError = h("div", { role: "alert" });
  const submit = h("button", { class: "btn btn--primary", type: "submit" }, "Kaydet");

  const updateBio = () => {
    const length = bioInput.value.length;
    bioCounter.textContent = `${length}/${MAX_BIO}`;
    bioCounter.className = "char-counter" + (length > MAX_BIO ? " char-counter--over" : length >= MAX_BIO - 20 ? " char-counter--near" : "");
    if (length > MAX_BIO) setBioError(`${length - MAX_BIO} karakter fazla.`);
    else setBioError(null);
  };
  bioInput.addEventListener("input", updateBio);

  const form = h("form", { class: "card stack", novalidate: true },
    photoPanel,
    cover.element,
    name.field,
    username.field,
    h("div", { class: "field" },
      h("label", { class: "field__label", for: "bio" }, "Hakkında"),
      bioInput,
      h("div", { class: "form-actions" }, bioError, h("div", { class: "form-actions__buttons" }, emojiButton(bioInput), bioCounter)),
    ),
    picker.element,
    h("p", { class: "field__hint" }, "Bir hobiyi kaldırırsan o hobinin sekmesi akışından kalkar; o hobide paylaştığın gönderiler silinmez."),
    formError,
    h("div", { class: "form-actions" },
      h("div", { class: "form-actions__buttons" },
        h("a", { class: "btn btn--ghost", href: "profil.html" }, "Vazgeç"),
        submit,
      ),
    ),
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    replaceChildren(formError);

    let ok = [name.validate(), username.validate()].every(Boolean);
    if (bioInput.value.length > MAX_BIO) ok = false;
    if (!picker.validate()) ok = false;
    if (!ok) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    submit.disabled = true;
    submit.textContent = "Kaydediliyor…";
    try {
      await updateMe({
        name: name.input.value.trim(),
        username: username.input.value,
        bio: bioInput.value.trim(),
        photo_url: photoUrl || null,
        cover: cover.getSelected(),
        hobby_ids: picker.getSelected(),
      });
      location.href = "profil.html";
    } catch (err) {
      submit.disabled = false;
      submit.textContent = "Kaydet";
      const setters = { name: name.setError, username: username.setError, bio: setBioError, photo_url: (m) => { photoError.textContent = m ?? ""; }, cover: cover.setError, hobby_ids: picker.setError };
      if (err.code === "VALIDATION" && showFieldErrors(err.fields, setters)) return;
      if (err.code === "USERNAME_TAKEN") { username.setError(err.message); username.input.focus(); return; }
      replaceChildren(formError, h("p", { class: "notice notice--error" }, err.message));
    }
  });

  replaceChildren(root, form);
  updateBio();
  updatePreview();
}
