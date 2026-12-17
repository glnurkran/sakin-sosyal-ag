/*
  Giriş / Kayıt ekranı (index.html)
  index.html        → Giriş yap
  index.html?kayit  → Kayıt ol (ad, kullanıcı adı, e-posta, şifre, 1–3 hobi; gerekiyorsa davet kodu)
  Zaten giriş yapılmışsa doğrudan akışa gider.
  Demo hesap notu yalnızca sunucuda demo verisi varken, davet kodu alanı yalnızca gerektiğinde gösterilir.
*/

import { getAuthOptions, getHobbies, getMe, login, register, USE_MOCK } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { createField, createHobbyPicker, showFieldErrors } from "../ortak/form.js";
import { renderThemeToggle } from "../ortak/theme.js";

const panel = document.getElementById("auth-panel");
// Sunucudan gelir; alınamazsa davet alanı ve demo notu gösterilmez
let options = { invite_required: false, demo: false };

const tabs = {
  giris: document.getElementById("tab-giris"),
  kayit: document.getElementById("tab-kayit"),
};

init();

async function init() {
  try {
    await getMe();
    location.replace("akis.html");
    return;
  } catch {
    /* giriş yapılmamış: formu göster */
  }

  try {
    options = await getAuthOptions();
  } catch {
    /* seçenekler alınamazsa varsayılanlarla devam */
  }

  document.body.prepend(renderThemeToggle({ className: "theme-toggle--corner" }));

  tabs.giris.addEventListener("click", () => showMode("giris", { focus: true }));
  tabs.kayit.addEventListener("click", () => showMode("kayit", { focus: true }));
  Object.values(tabs).forEach((tab) => tab.addEventListener("keydown", onTabKeydown));

  showMode(new URLSearchParams(location.search).has("kayit") ? "kayit" : "giris");
}

function showMode(mode, { focus = false } = {}) {
  for (const [key, tab] of Object.entries(tabs)) {
    tab.setAttribute("aria-selected", key === mode ? "true" : "false");
    tab.tabIndex = key === mode ? 0 : -1;
  }
  panel.setAttribute("aria-labelledby", tabs[mode].id);
  history.replaceState(null, "", mode === "kayit" ? "?kayit" : location.pathname);
  document.title = `${mode === "kayit" ? "Kayıt ol" : "Giriş yap"} · Sakin Sosyal Ağ`;

  if (mode === "kayit") renderRegister(focus);
  else renderLogin(focus);
}

function onTabKeydown(event) {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const next = tabs.giris.getAttribute("aria-selected") === "true" ? "kayit" : "giris";
  showMode(next);
  tabs[next].focus();
}

/* Giriş ------------------------------------------------------------------- */

function renderLogin(focus) {
  const email = createField({ name: "email", label: "E-posta", type: "email", autocomplete: "email", placeholder: "ornek@posta.com" });
  const password = createField({ name: "password", label: "Şifre", type: "password", autocomplete: "current-password" });
  const formError = h("div", { role: "alert" });
  const submit = h("button", { class: "btn btn--primary btn--block", type: "submit" }, "Giriş yap");

  const form = h("form", { class: "stack", novalidate: true },
    email.field,
    password.field,
    formError,
    submit,
    // Demo hesapları yalnızca demo verisi kurulu sunucuda (geliştirme) ve sahte veride vardır
    options.demo
      ? h("p", { class: "notice notice--info auth-demo" },
          "Demo hesabı: ", h("strong", {}, "deniz@ornek.com"), " · şifre ", h("strong", {}, "sakin1234"),
          ". Diğer demo hesapları: ayse, mert, can, zeynep, elif (@ornek.com, aynı şifre).",
          USE_MOCK ? " Şu an sahte veriyle çalışıyorsun." : "")
      : null,
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    replaceChildren(formError);
    let missing = false;
    if (!email.input.value.trim()) { email.setError("E-posta adresini yazmalısın."); missing = true; }
    if (!password.input.value) { password.setError("Şifreni yazmalısın."); missing = true; }
    if (missing) return;

    setBusy(submit, true, "Giriş yapılıyor…");
    try {
      await login(email.input.value.trim(), password.input.value);
      location.href = "akis.html";
    } catch (err) {
      setBusy(submit, false, "Giriş yap");
      if (err.code === "VALIDATION" && showFieldErrors(err.fields, { email: email.setError, password: password.setError })) return;
      replaceChildren(formError, h("p", { class: "notice notice--error" }, err.message));
      password.input.select();
    }
  });

  replaceChildren(panel, form);
  if (focus) email.input.focus();
}

/* Kayıt -------------------------------------------------------------------- */

async function renderRegister(focus) {
  replaceChildren(panel, h("p", { class: "muted" }, "Yükleniyor…"));

  let hobbies;
  try {
    hobbies = await getHobbies();
  } catch (err) {
    replaceChildren(panel, h("p", { class: "notice notice--error", role: "alert" }, err.message));
    return;
  }

  const name = createField({ name: "name", label: "Adın", autocomplete: "name", maxlength: 50, placeholder: "Ad Soyad" });
  const username = createField({
    name: "username",
    label: "Kullanıcı adı",
    autocomplete: "username",
    maxlength: 20,
    hint: "3–20 karakter; küçük harf, rakam ve _ kullanabilirsin.",
  });
  const email = createField({ name: "email", label: "E-posta", type: "email", autocomplete: "email", placeholder: "ornek@posta.com" });
  const password = createField({ name: "password", label: "Şifre", type: "password", autocomplete: "new-password", hint: "En az 8 karakter." });
  const picker = createHobbyPicker(hobbies, { legend: "Hangi hobilerle ilgileniyorsun?" });
  const invite = options.invite_required
    ? createField({ name: "invite_code", label: "Davet kodu", autocomplete: "off", hint: "Seni davet eden kişiden aldığın kod." })
    : null;
  const formError = h("div", { role: "alert" });
  const submit = h("button", { class: "btn btn--primary btn--block", type: "submit" }, "Kayıt ol");

  // Kullanıcı adı yazılırken küçük harfe çevrilir, boşluk silinir
  username.input.addEventListener("input", () => {
    const cleaned = username.input.value.toLocaleLowerCase("tr-TR").replace(/\s+/g, "");
    if (cleaned !== username.input.value) username.input.value = cleaned;
  });

  const form = h("form", { class: "stack", novalidate: true },
    name.field,
    username.field,
    email.field,
    password.field,
    invite?.field,
    picker.element,
    h("p", { class: "field__hint" }, "Akışında Arkadaşlarım sekmesinin yanında seçtiğin hobilerin sekmeleri olur. Hobilerini sonradan profilinden değiştirebilirsin."),
    formError,
    submit,
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    replaceChildren(formError);

    // Sunucu da kontrol eder; burada yalnızca açık eksikler yakalanır
    let ok = true;
    if (!name.input.value.trim()) { name.setError("Adını yazmalısın."); ok = false; }
    if (!/^[a-z0-9_]{3,20}$/.test(username.input.value)) { username.setError("Bu kullanıcı adı yukarıdaki kurala uymuyor."); ok = false; }
    if (!email.input.value.includes("@")) { email.setError("Geçerli bir e-posta adresi yazmalısın."); ok = false; }
    if (password.input.value.length < 8) { password.setError("Şifren en az 8 karakter olmalı."); ok = false; }
    if (invite && !invite.input.value.trim()) { invite.setError("Davet kodunu yazmalısın."); ok = false; }
    if (!picker.validate()) ok = false;
    if (!ok) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    setBusy(submit, true, "Hesabın oluşturuluyor…");
    try {
      await register({
        name: name.input.value.trim(),
        username: username.input.value,
        email: email.input.value.trim(),
        password: password.input.value,
        hobby_ids: picker.getSelected(),
        ...(invite ? { invite_code: invite.input.value.trim() } : {}),
      });
      location.href = "akis.html";
    } catch (err) {
      setBusy(submit, false, "Kayıt ol");
      const setters = { name: name.setError, username: username.setError, email: email.setError, password: password.setError, hobby_ids: picker.setError };
      if (invite) setters.invite_code = invite.setError;
      if (err.code === "VALIDATION" && showFieldErrors(err.fields, setters)) return;
      if (err.code === "EMAIL_TAKEN") { email.setError(err.message); email.input.focus(); return; }
      if (err.code === "USERNAME_TAKEN") { username.setError(err.message); username.input.focus(); return; }
      replaceChildren(formError, h("p", { class: "notice notice--error" }, err.message));
    }
  });

  replaceChildren(panel, form);
  if (focus) name.input.focus();
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  button.textContent = label;
}
