/*
  Üst menü: 8 ekranın hepsinde aynı.
  Sayfada <div id="app-header"></div> olmalı; renderHeader("akis") ile doldurulur.
  Bekleyen istek varsa "Arkadaşlar"da, görülmemiş yorum ya da kabul varsa zilde küçük bir nokta çıkar (sayı yok).
  Nokta sayfa açılırken hesaplanır; yeni bir bildirim gelince (live-notify.js, 20 sn'de bir) menü yeniden çizilir
  ve ekranın köşesinde türüne özel simgeli küçük bir bildirim kutusu belirir.
  "Profil" bağlantısının yanında kullanıcının küçük fotoğrafı (yoksa baş harfleri) durur.
*/

import { getMe, getNotificationDot } from "../api.js";
import { renderAvatar } from "./avatar.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { renderLeaves } from "./leaves.js";
import { startLiveNotifications } from "./live-notify.js";
import { renderThemeToggle } from "./theme.js";

const LINKS = [
  { key: "akis", label: "Akış", href: "akis.html" },
  { key: "arama", label: "Arama", href: "arama.html" },
  { key: "arkadaslar", label: "Arkadaşlar", href: "arkadaslar.html", dot: "requests", dotText: "yeni istek var" },
  { key: "bildirimler", label: "Bildirimler", href: "bildirimler.html", iconOnly: "bell", dot: "any", dotText: "yeni bildirim var" },
  { key: "profil", label: "Profil", href: "profil.html" },
];

export async function renderHeader(current) {
  const mount = document.getElementById("app-header");
  if (!mount) return;
  renderLeaves("page"); // arka plan yaprakları: menünün olduğu her sayfada, bir kez

  // Nokta ve kullanıcı bilgisi birlikte istenir; biri gelmezse menü yine çizilir
  const [dotResult, meResult] = await Promise.allSettled([getNotificationDot(), getMe()]);
  const dot = dotResult.status === "fulfilled" ? dotResult.value : {};
  // Zil, görülmemiş yorum ve kabulde yanar; bekleyen istek "Arkadaşlar"daki noktayla gösterilir
  // (bekleyen istek yanıtlanana kadar durduğu için zilde olsaydı nokta hiç sönmezdi).
  const dots = { requests: Boolean(dot.requests), any: Boolean(dot.comments || dot.accepted) };
  const me = meResult.status === "fulfilled" ? meResult.value : null;

  const nav = h("nav", { "aria-label": "Ana menü" },
    h("ul", { class: "app-nav" },
      LINKS.map((link) => {
        const isProfile = link.key === "profil";
        const className = isProfile ? "app-nav__link app-nav__link--profile"
          : link.iconOnly ? "app-nav__link app-nav__link--icon" : "app-nav__link";
        return h("li", {},
          h("a", {
            class: className,
            href: link.href,
            "aria-current": link.key === current ? "page" : null,
            title: link.iconOnly ? link.label : null,
          },
            isProfile && me ? renderAvatar(me, { size: "nav" }) : null,
            link.iconOnly ? icon(link.iconOnly, { size: 18 }) : null,
            h("span", { class: isProfile ? "app-nav__label" : link.iconOnly ? "visually-hidden" : null }, link.label),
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

  // Giriş yapılmışsa anlık bildirimleri başlat (bir kez); yeni bildirim gelince menü noktaları yenilenir
  if (me) startLiveNotifications(me, () => renderHeader(current));
}
