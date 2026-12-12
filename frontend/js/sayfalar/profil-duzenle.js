/*
  Profil düzenleme ekranı: ad, kullanıcı adı, hakkında, fotoğraf, hobiler (1–3)
  Hobiler değişince akıştaki hobi sekmeleri de değişir; eski gönderiler silinmez.
  Fotoğraf yükleme ilk sürümde yok; isteyen bir görsel bağlantısı yapıştırabilir.
*/

import { getHobbies, getMe, updateMe } from "../api.js";
import { renderAvatar } from "../ortak/avatar.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { createField, createHobbyPicker, showFieldErrors } from "../ortak/form.js";
import { renderHeader } from "../ortak/header.js";

const MAX_BIO = 160;
const root = document.getElementById("edit-root");

init();

async function init() {
  renderHeader("profil");

  let me;
  let hobbies;
  try {
    [me, hobbies] = await Promise.all([getMe(), getHobbies()]);
  } catch (err) {
    if (err.status === 401) location.href = "index.html";
    else replaceChildren(root, h("p", { class: "notice notice--error", role: "alert" }, err.message));
    return;
  }

  renderForm(me, hobbies);
}

function renderForm(me, hobbies) {
  const name = createField({ name: "name", label: "Adın", value: me.name, autocomplete: "name", maxlength: 50 });
  const username = createField({
    name: "username",
    label: "Kullanıcı adı",
    value: me.username,
    autocomplete: "username",
    maxlength: 20,
    hint: "3–20 karakter; küçük harf, rakam ve _ kullanabilirsin. Değişirse profil bağlantın da değişir.",
  });
  username.input.addEventListener("input", () => {
    const cleaned = username.input.value.toLocaleLowerCase("tr-TR").replace(/\s+/g, "");
    if (cleaned !== username.input.value) username.input.value = cleaned;
  });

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

  const photo = createField({
    name: "photo_url",
    label: "Fotoğraf bağlantısı",
    type: "url",
    value: me.photo_url ?? "",
    placeholder: "https://…",
    hint: "İsteğe bağlı. Boş bırakırsan adının baş harfleri görünür.",
  });
  const preview = h("div", { class: "photo-preview" });
  const updatePreview = () => replaceChildren(preview,
    renderAvatar({ name: name.input.value || me.name, photo_url: photo.input.value.trim() }, { large: true }),
    h("span", { class: "field__hint" }, "Önizleme"),
  );
  photo.input.addEventListener("input", updatePreview);
  name.input.addEventListener("input", updatePreview);

  const picker = createHobbyPicker(hobbies, { selectedIds: me.hobbies.map((hb) => hb.id), legend: "Hobilerin" });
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
    preview,
    name.field,
    username.field,
    h("div", { class: "field" },
      h("label", { class: "field__label", for: "bio" }, "Hakkında"),
      bioInput,
      h("div", { class: "form-actions" }, bioError, bioCounter),
    ),
    photo.field,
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

    let ok = true;
    if (!name.input.value.trim()) { name.setError("Adını yazmalısın."); ok = false; }
    if (!/^[a-z0-9_]{3,20}$/.test(username.input.value)) { username.setError("Bu kullanıcı adı yukarıdaki kurala uymuyor."); ok = false; }
    if (bioInput.value.length > MAX_BIO) ok = false;
    const photoUrl = photo.input.value.trim();
    if (photoUrl && !/^https?:\/\/\S+$/i.test(photoUrl)) { photo.setError("Fotoğraf bağlantısı http:// ya da https:// ile başlamalı."); ok = false; }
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
        hobby_ids: picker.getSelected(),
      });
      location.href = "profil.html";
    } catch (err) {
      submit.disabled = false;
      submit.textContent = "Kaydet";
      const setters = { name: name.setError, username: username.setError, bio: setBioError, photo_url: photo.setError, hobby_ids: picker.setError };
      if (err.code === "VALIDATION" && showFieldErrors(err.fields, setters)) return;
      if (err.code === "USERNAME_TAKEN") { username.setError(err.message); username.input.focus(); return; }
      replaceChildren(formError, h("p", { class: "notice notice--error" }, err.message));
    }
  });

  replaceChildren(root, form);
  updateBio();
  updatePreview();
}
