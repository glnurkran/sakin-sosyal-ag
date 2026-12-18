/*
  Form parçaları: Giriş/Kayıt ve Profil düzenleme ekranlarında ortak.
  - createField: etiket + kutu + ipucu + hata satırı. validate verilirse kutudan çıkınca denetler;
    bir kez denetlenen kutu sonra her tuşta yeniden denetlenir, düzelince uyarı kendiliğinden kalkar.
  - createHobbyPicker: hobi seçimi (en az 1, üst sınır yok)
  - addPasswordToggle, createPasswordStrength: şifre kutusu için göster/gizle ve güç göstergesi
  - showFieldErrors: sunucunun VALIDATION hatasındaki alanları ilgili kutuların altına yazar
*/

import { h } from "./dom.js";
import { icon } from "./icons.js";

let counter = 0;

export function createField({ name, label, type = "text", value = "", autocomplete, hint, placeholder, maxlength, validate, after, inputmode, autocapitalize, spellcheck }) {
  const id = `field-${name}-${++counter}`;
  const hintId = hint ? `${id}-hint` : null;
  const errorId = `${id}-error`;

  const input = h("input", {
    class: "input",
    id,
    name,
    type,
    autocomplete,
    placeholder,
    maxlength,
    inputmode,
    autocapitalize,
    spellcheck,
    "aria-describedby": [hintId, errorId].filter(Boolean).join(" "),
  });
  input.value = value;

  const error = h("span", { class: "field__error", id: errorId, "aria-live": "polite" });

  const field = h("div", { class: "field" },
    h("label", { class: "field__label", for: id }, label),
    input,
    hint ? h("span", { class: "field__hint", id: hintId }, hint) : null,
    after ?? null,
    error,
  );

  const setError = (message) => {
    error.textContent = message ?? "";
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };

  // touched: kutu bir kez denetlendi (çıkıldı ya da form gönderildi)
  let touched = false;
  const check = () => {
    const message = validate ? validate(input.value) : null;
    setError(message);
    return !message;
  };
  input.addEventListener("input", () => {
    if (validate && touched) check();
    else setError(null);
  });
  input.addEventListener("blur", () => {
    if (!validate || input.value === "") return; // boş kutudan geçmek uyarı vermez; gönderirken denetlenir
    touched = true;
    check();
  });

  return {
    field,
    input,
    setError,
    /** Kutuyu şimdi denetler ve sonucu gösterir; geçerliyse true. */
    validate: () => { touched = true; return check(); },
  };
}

export function createHobbyPicker(hobbies, { name = "hobby_ids", selectedIds = [], min = 1, legend = "Hobilerin" } = {}) {
  const error = h("span", { class: "field__error", role: "alert" });
  const inputs = [];

  const items = hobbies.map((hobby) => {
    const id = `${name}-${hobby.id}-${++counter}`;
    const input = h("input", { type: "checkbox", name, id, value: hobby.id });
    input.checked = selectedIds.includes(hobby.id);
    inputs.push(input);
    return h("li", { class: "hobby-option" }, input, h("label", { for: id }, hobby.name));
  });

  inputs.forEach((i) => i.addEventListener("change", () => { error.textContent = ""; }));

  const element = h("fieldset", { class: "field fieldset" },
    h("legend", { class: "field__label" }, legend),
    h("span", { class: "field__hint" }, "İstediğin kadar seçebilirsin."),
    h("ul", { class: "chip-list", role: "list" }, items),
    error,
  );

  return {
    element,
    getSelected: () => inputs.filter((i) => i.checked).map((i) => Number(i.value)),
    setError: (message) => { error.textContent = message ?? ""; },
    validate: () => {
      const count = inputs.filter((i) => i.checked).length;
      if (count < min) {
        error.textContent = `En az ${min} hobi seçmelisin.`;
        return false;
      }
      return true;
    },
  };
}

/** VALIDATION hatasının fields nesnesini { alanAdı: setError } eşlemesine dağıtır. */
export function showFieldErrors(fields, setters) {
  let shown = false;
  for (const [key, message] of Object.entries(fields ?? {})) {
    if (setters[key]) {
      setters[key](message);
      shown = true;
    }
  }
  return shown;
}

/** Şifre kutusuna "göster / gizle" düğmesi ekler. */
export function addPasswordToggle({ input }) {
  const button = h("button", { class: "input-action", type: "button", "aria-label": "Şifreyi göster", "aria-pressed": "false" }, icon("eye"));
  button.addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.setAttribute("aria-pressed", show ? "true" : "false");
    button.setAttribute("aria-label", show ? "Şifreyi gizle" : "Şifreyi göster");
    button.replaceChildren(icon(show ? "eye-off" : "eye"));
    input.focus();
  });
  const wrap = h("div", { class: "input-wrap" });
  input.replaceWith(wrap);
  wrap.append(input, button);
}

/** Şifre gücü göstergesi: üç parçalı ince çubuk ve "Zayıf / Orta / Güçlü" yazısı; yazdıkça güncellenir. */
export function createPasswordStrength(getStrength) {
  const text = h("span", { class: "pw-strength__text", role: "status" });
  const element = h("div", { class: "pw-strength", dataset: { level: "0" } },
    h("span", { class: "pw-strength__bar", "aria-hidden": "true" }, h("span"), h("span"), h("span")),
    text,
  );
  const update = (value) => {
    const { level, label } = getStrength(value);
    element.dataset.level = String(level);
    const message = label ? `Şifre gücü: ${label}` : "";
    if (text.textContent !== message) text.textContent = message;
  };
  update("");
  return { element, update };
}
