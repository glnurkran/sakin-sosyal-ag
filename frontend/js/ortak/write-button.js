/*
  Kalem düğmesi: sağ alt köşede duran, gönderi yazma ekranını açan küçük yuvarlak bağlantı.
  - Aşağı kaydırırken söner (okurken yazının üstünü kapatmasın), yukarı kaydırınca geri gelir.
  - Günlük hak dolduysa hiç çıkmaz; gönderi silinip hak geri gelirse belirir.
  - Akışta, üstteki yazma alanı (hideWhile) ekrandayken gizlidir; aynı anda iki yazma yeri olmaz.
*/

import { getQuota } from "../api.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";

const SCROLL_STEP = 8; // px; bundan küçük kaydırmalar yön değişimi sayılmaz

/**
 * hideWhile: ekranda göründüğü sürece düğmeyi gizleyen öğe.
 * hrefFor: tıklama anındaki adresi veren işlev (akışta seçili hobi için).
 * quotaRequest: sayfa günlük hakkı zaten istediyse aynı istek kullanılır.
 */
export function showWriteButton({ hideWhile = null, hrefFor = () => "gonderi-yaz.html", quotaRequest = getQuota() } = {}) {
  let hasQuota = false;
  let scrolledDown = false;
  let blocked = Boolean(hideWhile);
  let lastY = window.scrollY;

  const button = h("a", {
    class: "write-button is-hidden",
    href: "gonderi-yaz.html",
    "aria-label": "Gönderi yaz",
    title: "Gönderi yaz",
    onClick: () => { button.href = hrefFor(); },
  }, icon("edit", { size: 22 }));
  document.body.append(button);

  const update = () => button.classList.toggle("is-hidden", !hasQuota || blocked || scrolledDown);

  const checkQuota = async (request) => {
    try {
      hasQuota = (await request).left > 0;
    } catch {
      hasQuota = false; // hak bilinmiyorsa düğme çıkmaz; akıştaki yazma alanı yine açık
    }
    update();
  };

  window.addEventListener("scroll", () => {
    const y = Math.max(0, window.scrollY); // iOS'ta sayfa esnerken eksiye düşebilir
    if (Math.abs(y - lastY) < SCROLL_STEP && y > 0) return;
    scrolledDown = y > lastY;
    lastY = y;
    update();
  }, { passive: true });

  if (hideWhile) {
    new IntersectionObserver(([entry]) => {
      blocked = entry.isIntersecting;
      update();
    }).observe(hideWhile);
  }

  window.addEventListener("sakin:post-deleted", () => checkQuota(getQuota()));
  // Geri tuşuyla bellekten gelen sayfada hak bu arada değişmiş olabilir
  window.addEventListener("pageshow", (event) => { if (event.persisted) checkQuota(getQuota()); });

  checkQuota(quotaRequest);
}
