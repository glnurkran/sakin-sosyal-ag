/*
  Üst menü: 8 ekranın hepsinde aynı.
  Sayfada <div id="app-header"></div> olmalı; renderHeader("akis") ile doldurulur.
  Yeni istek veya yorum varsa ilgili bağlantıda küçük bir nokta çıkar (sayı yok).
  Nokta yalnızca sayfa açılırken hesaplanır; canlı güncellenmez (bilinçli karar).
*/

import { getNotificationDot } from "../api.js";
import { h } from "./dom.js";

const LINKS = [
  { key: "akis", label: "Akış", href: "akis.html" },
  { key: "arama", label: "Arama", href: "arama.html" },
  { key: "arkadaslar", label: "Arkadaşlar", href: "arkadaslar.html", dot: "requests", dotText: "yeni istek var" },
  { key: "profil", label: "Profil", href: "profil.html", dot: "comments", dotText: "yeni yorum var" },
];

export async function renderHeader(current) {
  const mount = document.getElementById("app-header");
  if (!mount) return;

  let dots = { requests: false, comments: false };
  try {
    dots = await getNotificationDot();
  } catch {
    /* nokta gösterilemezse menü yine çalışır */
  }

  const nav = h("nav", { "aria-label": "Ana menü" },
    h("ul", { class: "app-nav" },
      LINKS.map((link) =>
        h("li", {},
          h("a", { class: "app-nav__link", href: link.href, "aria-current": link.key === current ? "page" : null },
            link.label,
            link.dot && dots[link.dot] ? [h("span", { class: "dot", "aria-hidden": "true" }), h("span", { class: "visually-hidden" }, ` (${link.dotText})`)] : null,
          ),
        ),
      ),
    ),
  );

  // Çizilen menü aynı id'yi taşır; böylece bir istek kabul edilince menü yeniden çizilip nokta güncellenebilir
  mount.replaceWith(
    h("header", { class: "app-header", id: "app-header" },
      h("div", { class: "app-header__inner" },
        h("a", { class: "app-logo", href: "akis.html" },
          h("img", { class: "app-logo__mark", src: "img/logo.svg", alt: "", width: "28", height: "28" }),
          "Sakin",
        ),
        nav,
      ),
    ),
  );
}
