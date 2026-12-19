/*
  Giriş / Kayıt ekranı (index.html)
  index.html        → Giriş yap
  index.html?kayit  → Kayıt ol (ad, kullanıcı adı, e-posta, şifre, en az 1 hobi; gerekiyorsa davet kodu)
  ?donus=gonderi.html%3Fid%3D42 varsa girişten sonra o sayfaya, yoksa akışa gidilir (ortak/return-to.js).
  Zaten giriş yapılmışsa form gösterilmez, doğrudan oraya gidilir.
  Demo hesap notu yalnızca sunucuda demo verisi varken, davet kodu alanı yalnızca gerektiğinde gösterilir.
*/

import { getAuthOptions, getHobbies, getMe, login, register, USE_MOCK } from "../api.js";
import { h, replaceChildren } from "../ortak/dom.js";
import { addPasswordToggle, createField, createHobbyPicker, createPasswordStrength, showFieldErrors } from "../ortak/form.js";
import { checkName, checkPassword, checkUsername, describeEmailProblem, passwordStrength } from "../ortak/validators.js";
import { renderLeaves } from "../ortak/leaves.js";
import { readTarget } from "../ortak/return-to.js";
import { renderThemeToggle } from "../ortak/theme.js";

const returnTo = readTarget(location.search);
const panel = document.getElementById("auth-panel");
// Sunucudan gelir; alınamazsa davet alanı ve demo notu gösterilmez
let options = { invite_required: false, demo: false };

const tabs = {
  giris: document.getElementById("tab-giris"),
  kayit: document.getElementById("tab-kayit"),
};

renderLeaves("auth");
init();

async function init() {
  try {
    await getMe();
    location.replace(returnTo ?? "akis.html");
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
  // Sayfa yenilense de dönülecek yer unutulmasın
  const query = [mode === "kayit" ? "kayit" : null, returnTo ? `donus=${encodeURIComponent(returnTo)}` : null].filter(Boolean).join("&");
  history.replaceState(null, "", query ? `?${query}` : location.pathname);
  document.title = `${mode === "kayit" ? "Kayıt ol" : "Giriş yap"} · Sakin Sosyal Ağ`;

  if (mode === "kayit") renderRegister(focus);
  else renderLogin(focus);
}

const isSelected = (mode) => tabs[mode].getAttribute("aria-selected") === "true";

function onTabKeydown(event) {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  const next = tabs.giris.getAttribute("aria-selected") === "true" ? "kayit" : "giris";
  showMode(next);
  tabs[next].focus();
}

/* Giriş ------------------------------------------------------------------- */

function renderLogin(focus) {
  const email = createField({
    name: "email", label: "E-posta", type: "email", autocomplete: "email", placeholder: "ornek@posta.com", spellcheck: "false",
    validate: (value) => describeEmailProblem(value),
  });
  const password = createField({
    name: "password", label: "Şifre", type: "password", autocomplete: "current-password",
    validate: (value) => (value ? null : "Şifreni yazmalısın."),
  });
  addPasswordToggle(password);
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
    const ok = [email.validate(), password.validate()].every(Boolean);
    if (!ok) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    setBusy(submit, true, "Giriş yapılıyor…");
    try {
      await login(email.input.value.trim(), password.input.value);
      location.href = returnTo ?? "akis.html";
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
    if (isSelected("kayit")) replaceChildren(panel, h("p", { class: "notice notice--error", role: "alert" }, err.message));
    return;
  }
  if (!isSelected("kayit")) return; // beklerken "Giriş yap"a dönüldü: giriş formunun üstüne yazılmasın

  const name = createField({
    name: "name", label: "Adın", autocomplete: "name", maxlength: 50, placeholder: "Ad Soyad",
    validate: checkName,
  });
  const username = createField({
    name: "username",
    label: "Kullanıcı adı",
    autocomplete: "username",
    maxlength: 20,
    autocapitalize: "none",
    spellcheck: "false",
    hint: "3–20 karakter; harfle başlar. Küçük harf (Türkçe karakter olmadan), rakam ve _ kullanabilirsin.",
    validate: checkUsername,
  });
  const email = createField({
    name: "email", label: "E-posta", type: "email", autocomplete: "email", placeholder: "ornek@posta.com", spellcheck: "false",
    validate: (value) => describeEmailProblem(value),
  });
  const strength = createPasswordStrength(passwordStrength);
  const password = createField({
    name: "password",
    label: "Şifre",
    type: "password",
    autocomplete: "new-password",
    hint: "En az 8 karakter. Birkaç kelimelik uzun bir şifre hem güçlü hem akılda kalıcıdır.",
    after: strength.element,
    validate: checkPassword,
  });
  addPasswordToggle(password);
  password.input.addEventListener("input", () => strength.update(password.input.value));
  const picker = createHobbyPicker(hobbies, { legend: "Hangi hobilerle ilgileniyorsun?" });
  const invite = options.invite_required
    ? createField({
        name: "invite_code", label: "Davet kodu", autocomplete: "off", autocapitalize: "characters", spellcheck: "false",
        placeholder: "SAKIN-XXXXXX", hint: "Seni davet eden kişiden aldığın kod.",
        validate: (value) => (value.trim() ? null : "Davet kodunu yazmalısın."),
      })
    : null;
  const formError = h("div", { role: "alert" });
  const submit = h("button", { class: "btn btn--primary btn--block", type: "submit" }, "Kayıt ol");

  // Kullanıcı adı yazılırken küçük harfe çevrilir, boşluk silinir (Türkçe harfler kalır, uyarıyla söylenir)
  username.input.addEventListener("input", () => {
    const cleaned = username.input.value.toLocaleLowerCase("tr-TR").replace(/\s+/g, "");
    if (cleaned !== username.input.value) username.input.value = cleaned;
  }, { capture: true });
  // Davet kodu büyük harfe çevrilir
  invite?.input.addEventListener("input", () => {
    const upper = invite.input.value.toLocaleUpperCase("en-US");
    if (upper !== invite.input.value) invite.input.value = upper;
  }, { capture: true });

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

    // Sunucu aynı kuralları yeniden denetler; burada kişi göndermeden önce uyarılır
    const results = [name, username, email, password, invite].filter(Boolean).map((f) => f.validate());
    results.push(picker.validate());
    if (!results.every(Boolean)) {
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
      location.href = returnTo ?? "akis.html";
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
