/*
  Form parçaları: Giriş/Kayıt ve Profil düzenleme ekranlarında ortak.
  - createField: etiket + kutu + ipucu + hata satırı
  - createHobbyPicker: 1–3 hobi seçimi (3 seçilince diğerleri kilitlenir)
  - showFieldErrors: sunucunun VALIDATION hatasındaki alanları ilgili kutuların altına yazar
*/

import { h } from "./dom.js";

let counter = 0;

export function createField({ name, label, type = "text", value = "", autocomplete, hint, placeholder, maxlength }) {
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
    "aria-describedby": [hintId, errorId].filter(Boolean).join(" "),
  });
  input.value = value;

  const error = h("span", { class: "field__error", id: errorId });

  const field = h("div", { class: "field" },
    h("label", { class: "field__label", for: id }, label),
    input,
    hint ? h("span", { class: "field__hint", id: hintId }, hint) : null,
    error,
  );

  const setError = (message) => {
    error.textContent = message ?? "";
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  };
  input.addEventListener("input", () => setError(null));

  return { field, input, setError };
}

export function createHobbyPicker(hobbies, { name = "hobby_ids", selectedIds = [], min = 1, max = 3, legend = "Hobilerin" } = {}) {
  const error = h("span", { class: "field__error", role: "alert" });
  const inputs = [];

  const items = hobbies.map((hobby) => {
    const id = `${name}-${hobby.id}-${++counter}`;
    const input = h("input", { type: "checkbox", name, id, value: hobby.id });
    input.checked = selectedIds.includes(hobby.id);
    inputs.push(input);
    return h("li", { class: "hobby-option" }, input, h("label", { for: id }, hobby.name));
  });

  const hint = h("span", { class: "field__hint" });

  const update = () => {
    const count = inputs.filter((i) => i.checked).length;
    inputs.forEach((i) => { i.disabled = !i.checked && count >= max; });
    hint.textContent = count >= max
      ? `En fazla ${max} hobi seçebilirsin. Değiştirmek için birinin seçimini kaldır.`
      : `${min} ile ${max} arasında seçebilirsin.`;
  };
  inputs.forEach((i) => i.addEventListener("change", () => { error.textContent = ""; update(); }));
  update();

  const element = h("fieldset", { class: "field fieldset" },
    h("legend", { class: "field__label" }, legend),
    hint,
    h("ul", { class: "chip-list", role: "list" }, items),
    error,
  );

  return {
    element,
    getSelected: () => inputs.filter((i) => i.checked).map((i) => Number(i.value)),
    setError: (message) => { error.textContent = message ?? ""; },
    validate: () => {
      const count = inputs.filter((i) => i.checked).length;
      if (count < min || count > max) {
        error.textContent = `${min} ile ${max} arasında hobi seçmelisin.`;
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
