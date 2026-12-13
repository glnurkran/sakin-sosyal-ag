/*
  Açılır menü: gönderi kartındaki "⋯" ve profildeki "Arkadaşsınız ▾" gibi düğmeler.
  - Düğmeye basınca açılır; ilk seçenek odaklanır
  - Yukarı/aşağı ok seçenekler arasında gezer, Esc kapatıp odağı düğmeye döndürür,
    Tab ya da dışarı tıklama kapatır
  - Gölge yok; yalnızca çerçeveli liste (tasarım kuralı)

  createMenu({
    toggleContent: [icon("dots")],          // düğmenin içi
    toggleClass: "post-menu__toggle",        // düğmenin görünümü
    label: "Gönderi seçenekleri",            // ekran okuyucu adı
    items: [{ label, icon, href } | { label, icon, onSelect, danger }],
  })
*/

import { h } from "./dom.js";
import { icon } from "./icons.js";

export function createMenu({ toggleContent, toggleClass = "post-menu__toggle", label, items }) {
  const wrapper = h("div", { class: "post-menu" });
  const toggle = h("button", {
    class: toggleClass,
    type: "button",
    "aria-label": label,
    "aria-haspopup": "menu",
    "aria-expanded": "false",
  }, toggleContent);

  const elements = items.map((it) => {
    const attrs = { class: it.danger ? "post-menu__item post-menu__item--danger" : "post-menu__item", role: "menuitem", tabindex: "-1" };
    const el = it.href ? h("a", { ...attrs, href: it.href }) : h("button", { ...attrs, type: "button" });
    el.append(icon(it.icon, { size: 16 }), it.label);
    if (!it.href) el.addEventListener("click", () => { close(); it.onSelect(); });
    return el;
  });

  const menu = h("div", { class: "post-menu__list", role: "menu", "aria-label": label, hidden: true }, elements);

  const onOutside = (event) => {
    if (!wrapper.contains(event.target)) close();
  };
  const open = () => {
    menu.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    elements[0]?.focus();
    document.addEventListener("click", onOutside, true);
  };
  function close({ focusToggle = false } = {}) {
    if (menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    document.removeEventListener("click", onOutside, true);
    if (focusToggle) toggle.focus();
  }

  toggle.addEventListener("click", () => (menu.hidden ? open() : close()));
  menu.addEventListener("keydown", (event) => {
    const index = elements.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); close({ focusToggle: true }); }
    else if (event.key === "ArrowDown") { event.preventDefault(); elements[(index + 1) % elements.length].focus(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); elements[(index - 1 + elements.length) % elements.length].focus(); }
    else if (event.key === "Tab") close();
  });

  wrapper.append(toggle, menu);
  return wrapper;
}
