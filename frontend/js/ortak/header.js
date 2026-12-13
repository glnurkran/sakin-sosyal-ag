/*
  Üst menü: 8 ekranın hepsinde aynı.
  Sayfada <div id="app-header"></div> olmalı; renderHeader("akis") ile doldurulur.
  Yeni istek veya yorum varsa ilgili bağlantıda küçük bir nokta çıkar (sayı yok).
  Nokta yalnızca sayfa açılırken hesaplanır; canlı güncellenmez (bilinçli karar).
  "Profil" bağlantısının yanında kullanıcının küçük fotoğrafı (yoksa baş harfleri) durur.
*/

import { getMe, getNotificationDot } from "../api.js";
import { renderAvatar } from "./avatar.js";
import { h } from "./dom.js";
import { renderThemeToggle } from "./theme.js";

const LINKS = [
  { key: "akis", label: "Akış", href: "akis.html" },
  { key: "arama", label: "Arama", href: "arama.html" },
  { key: "arkadaslar", label: "Arkadaşlar", href: "arkadaslar.html", dot: "requests", dotText: "yeni istek var" },
  { key: "profil", label: "Profil", href: "profil.html", dot: "comments", dotText: "yeni yorum var" },
];

export async function renderHeader(current) {
  const mount = document.getElementById("app-header");
  if (!mount) return;

  // Nokta ve kullanıcı bilgisi birlikte istenir; biri gelmezse menü yine çizilir
  const [dotResult, meResult] = await Promise.allSettled([getNotificationDot(), getMe()]);
  const dots = dotResult.status === "fulfilled" ? dotResult.value : { requests: false, comments: false };
  const me = meResult.status === "fulfilled" ? meResult.value : null;

  const nav = h("nav", { "aria-label": "Ana menü" },
    h("ul", { class: "app-nav" },
      LINKS.map((link) => {
        const isProfile = link.key === "profil";
        return h("li", {},
          h("a", {
            class: isProfile ? "app-nav__link app-nav__link--profile" : "app-nav__link",
            href: link.href,
            "aria-current": link.key === current ? "page" : null,
          },
            isProfile && me ? renderAvatar(me, { size: "nav" }) : null,
            h("span", { class: isProfile ? "app-nav__label" : null }, link.label),
            link.dot && dots[link.dot] ? [h("span", { class: "dot", "aria-hidden": "true" }), h("span", { class: "visually-hidden" }, ` (${link.dotText})`)] : null,
          ),
        );
      }),
    ),
  );

  // Çizilen menü aynı id'yi taşır; böylece bir istek kabul edilince menü yeniden çizilip nokta güncellenebilir
  mount.replaceWith(
    h("header", { class: "app-header", id: "app-header" },
      h("div", { class: "app-header__inner" },
        h("a", { class: "app-logo", href: "akis.html", "aria-label": "Sakin, akışa git" },
          h("img", { class: "app-logo__mark", src: "img/logo.svg", alt: "", width: "28", height: "28" }),
          h("span", { class: "app-logo__text" }, "Sakin"),
        ),
        h("div", { class: "app-header__end" }, nav, renderThemeToggle()),
      ),
    ),
  );
}
