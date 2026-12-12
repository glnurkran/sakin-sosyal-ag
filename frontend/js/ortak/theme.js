/*
  Aydınlık / karanlık mod düğmesi
  - Seçim tarayıcıda "sakin-tema" anahtarıyla saklanır.
  - Kullanıcı hiç seçim yapmadıysa cihazın ayarı izlenir; cihaz ayarı değişince sayfa da değişir.
*/

import { h, svg } from "./dom.js";

const STORAGE_KEY = "sakin-tema";

export function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function savedTheme() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelectorAll(".theme-toggle").forEach(updateButton);
}

export function setTheme(theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* kaydedilemezse yalnızca bu sayfada geçerli olur */
  }
  applyTheme(theme);
}

// Kayıtlı tercih yokken cihazın ayarı değişirse onu izle
const media = window.matchMedia?.("(prefers-color-scheme: dark)");
media?.addEventListener?.("change", (event) => {
  if (!savedTheme()) applyTheme(event.matches ? "dark" : "light");
});

function moonIcon() {
  return svg("svg", { viewBox: "0 0 24 24", width: "18", height: "18", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
    svg("path", { d: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" }),
  );
}

function sunIcon() {
  return svg("svg", { viewBox: "0 0 24 24", width: "18", height: "18", fill: "none", stroke: "currentColor", "stroke-width": "1.8", "stroke-linecap": "round", "aria-hidden": "true" },
    svg("circle", { cx: "12", cy: "12", r: "4" }),
    svg("path", { d: "M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" }),
  );
}

// Düğme, geçilecek modun simgesini gösterir: aydınlıkta ay, karanlıkta güneş
function updateButton(button) {
  const dark = currentTheme() === "dark";
  button.replaceChildren(dark ? sunIcon() : moonIcon());
  button.setAttribute("aria-label", dark ? "Aydınlık moda geç" : "Karanlık moda geç");
  button.setAttribute("title", dark ? "Aydınlık mod" : "Karanlık mod");
}

/** Menüye (veya giriş ekranına) konan küçük aç/kapa düğmesi. */
export function renderThemeToggle({ className = "" } = {}) {
  const button = h("button", { class: `theme-toggle ${className}`.trim(), type: "button" });
  button.addEventListener("click", () => setTheme(currentTheme() === "dark" ? "light" : "dark"));
  updateButton(button);
  return button;
}
