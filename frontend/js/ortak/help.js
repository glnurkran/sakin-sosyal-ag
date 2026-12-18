/*
  "Nasıl kullanılır": kısa açıklamalar.
  - helpCard(userId) → ana sayfada ilk girişte çıkan, "Anladım" deyince bir daha görünmeyen kart (ilk üç madde)
  - helpList(items)  → simgeli madde listesi; nasil-kullanilir.html tamamını gösterir
*/

import { h } from "./dom.js";
import { icon } from "./icons.js";

const DISMISSED_KEY = "sakin-yardim-goruldu";

export const HELP_ITEMS = [
  { icon: "edit", title: "Günde 2 gönderi", text: "Bir hobini seç, kısaca yaz. Paylaşım hakkın her gece yenilenir." },
  { icon: "bulb", title: "Beğeni yarışı yok", text: "Gönderilere Önerdim, İlham aldım ya da Denemek istiyorum diyebilirsin. Sayıları yalnızca gönderinin sahibi görür." },
  { icon: "user-plus", title: "Önce arkadaşlarını ekle", text: "Arama'dan bulup istek gönder. Yorumları yalnızca gönderi sahibi ve arkadaşları görür, yazar." },
  { icon: "message", title: "Yorum ve yanıt", text: "Arkadaşının gönderisine yorum yaz, yorumları beğen ya da yanıtla. Sana bir yanıt gelince haber veririz." },
  { icon: "bell", title: "Bildirimler", text: "Yeni bir şey olunca zilde küçük bir nokta yanar. Kaç tane olduğunu saymayız, acelesi yok." },
  { icon: "save", title: "Sonra okumak için kaydet", text: "Gönderinin sağ üstündeki üç noktadan kaydet. Hepsi profilindeki Kaydettiklerin sayfasında durur, yalnızca sen görürsün." },
  { icon: "bookmark", title: "Denemek istediklerin", text: "Denemek istiyorum dediğin kitap, şarkı ve filmler profilindeki listede birikir. Denediğinde tepkiye yeniden bas, listeden çıksın." },
  { icon: "clock", title: "Akışın bir sonu var", text: "Gönderiler yeniden eskiye sıralanır. Bitince bitti deriz, gün içinde yine uğrarsın." },
];

export function helpList(items) {
  return h("ul", { class: "help-list", role: "list" },
    items.map((item) =>
      h("li", { class: "help-list__item" },
        h("span", { class: "help-list__icon", "aria-hidden": "true" }, icon(item.icon, { size: 18 })),
        h("div", {},
          h("p", { class: "help-list__title" }, item.title),
          h("p", { class: "help-list__text" }, item.text),
        ),
      ),
    ),
  );
}

function dismissedIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(DISMISSED_KEY));
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

/** Kişi kartı daha önce kapattıysa null döner. */
export function helpCard(userId) {
  if (dismissedIds().includes(userId)) return null;
  const done = h("button", { class: "btn btn--primary btn--small", type: "button" }, "Anladım");
  const card = h("section", { class: "card help-card", "aria-labelledby": "help-title" },
    h("h2", { class: "card__title", id: "help-title" }, "Sakin nasıl kullanılır?"),
    helpList(HELP_ITEMS.slice(0, 3)),
    h("div", { class: "help-card__actions" },
      h("a", { href: "nasil-kullanilir.html" }, "Tümünü gör"),
      done,
    ),
  );
  done.addEventListener("click", () => {
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissedIds(), userId]));
    } catch {
      /* depolama kapalı: kart bir sonraki açılışta yine görünür */
    }
    card.remove();
  });
  return card;
}
