/*
  Emoji seçici: yazı alanlarının (gönderi, yorum, yanıt, yorum düzenleme, Hakkında) yanına küçük bir düğme.
  emojiButton(textarea) → düğme döner; basınca düğmenin yanında küçük bir pencere açılır.
  - Seçilen emoji imlecin olduğu yere eklenir; alanın "input" olayı tetiklenir, böylece karakter sayacı güncellenir.
  - Pencere açık kalır (birden fazla emoji seçilebilir); dışarı tıklayınca, Esc'e basınca ya da × ile kapanır.
  - Son kullanılanlar tarayıcıda saklanır ve en üstte gösterilir.
  Düğmenin simgesi icons.js'teki çizgi simgedir (arayüzde emoji kullanılmaz); emojiler yalnızca kullanıcının metnine girer.
*/

import { h } from "./dom.js";
import { icon } from "./icons.js";

const RECENT_KEY = "sakin-son-emojiler";
const RECENT_MAX = 16;

const CATEGORIES = [
  { name: "Yüzler", list: "😊 🙂 😀 😄 😁 😉 😍 🥰 😘 😋 😎 🤓 🤗 🤔 😌 😇 🙃 😅 😂 🤣 🥲 😭 😢 🥺 😮 😲 😳 😴 🙄 😬 😤 🥳 🤩 😐 😶" },
  { name: "Eller ve kalpler", list: "👍 👏 🙌 🙏 👋 🤝 ✌️ 👌 💪 ✨ ❤️ 🧡 💛 💚 💙 💜 🤍 🤎 💕 💖 💯 🔥 ⭐ 🌟" },
  { name: "Kitap", list: "📚 📖 📕 📗 📘 📙 🔖 ✍️ 📝 🖋️ 👓 ☕ 🫖 🕯️" },
  { name: "Müzik", list: "🎵 🎶 🎧 🎤 🎸 🎹 🎻 🥁 🎷 🎺 📻 💿" },
  { name: "Spor", list: "⚽ 🏀 🏐 🎾 🏓 🏸 🏊 🚴 🏃 🧘 🏋️ ⛰️ 🥾 🏆 🥇" },
  { name: "Film ve dizi", list: "🎬 🎥 🍿 📺 🎞️ 🎭 🎟️ 🛋️ 🌙" },
  { name: "Doğa ve yiyecek", list: "🌸 🌼 🌻 🌿 🍀 🍂 🌧️ ☀️ 🌈 🌊 🐱 🐶 🍰 🍕 🍎 🍵" },
].map((c) => ({ ...c, emojis: c.list.split(" ") }));

let openPanel = null; // aynı anda tek pencere

function loadRecent() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(list) ? list.slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

function remember(emoji) {
  try {
    const list = [emoji, ...loadRecent().filter((e) => e !== emoji)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* depolama kapalı: son kullanılanlar tutulmaz */
  }
}

/** Emojiyi imlecin olduğu yere ekler (seçili metin varsa yerine yazar). */
function insertAt(field, emoji) {
  const start = field.selectionStart ?? field.value.length;
  const end = field.selectionEnd ?? field.value.length;
  field.setRangeText(emoji, start, end, "end");
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.focus();
}

function closeOpen() {
  if (!openPanel) return;
  const { panel, trigger, cleanup } = openPanel;
  openPanel = null;
  panel.remove();
  cleanup();
  trigger.setAttribute("aria-expanded", "false");
}

/** Pencereyi düğmenin altına (yer yoksa üstüne) yerleştirir; ekrandan taşmaz. */
function place(panel, trigger) {
  const margin = 8;
  const rect = trigger.getBoundingClientRect();
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  // Düğmenin sağ kenarına hizalı; kaydırma çubuğu hariç görünür genişlikte kalır
  const viewport = document.documentElement.clientWidth;
  const left = Math.max(margin, Math.min(rect.right - width, viewport - width - margin));
  let top = rect.bottom + 6;
  if (top + height > window.innerHeight - margin && rect.top - height - 6 > margin) top = rect.top - height - 6;
  panel.style.left = `${left}px`;
  panel.style.top = `${Math.max(margin, top)}px`;
}

function buildPanel(field, panelId) {
  const recent = loadRecent();
  const sections = [
    recent.length ? { name: "Son kullandıkların", emojis: recent } : null,
    ...CATEGORIES,
  ].filter(Boolean);

  const close = h("button", { class: "emoji-panel__close", type: "button", "aria-label": "Emoji penceresini kapat" }, icon("x", { size: 14 }));
  close.addEventListener("click", () => { closeOpen(); field.focus(); });

  const body = h("div", { class: "emoji-panel__body" },
    sections.map((section) =>
      h("div", { class: "emoji-panel__section" },
        h("p", { class: "emoji-panel__title" }, section.name),
        h("div", { class: "emoji-panel__grid" },
          section.emojis.map((emoji) => {
            const button = h("button", { class: "emoji-panel__emoji", type: "button", "aria-label": emoji }, emoji);
            button.addEventListener("click", () => {
              insertAt(field, emoji);
              remember(emoji);
            });
            return button;
          }),
        ),
      ),
    ),
  );

  return h("div", { class: "emoji-panel", id: panelId, role: "dialog", "aria-label": "Emoji seç" },
    h("div", { class: "emoji-panel__head" }, h("span", {}, "Emoji ekle"), close),
    body,
  );
}

let counter = 0;

/** Yazı alanı için emoji düğmesi. */
export function emojiButton(field) {
  const panelId = `emoji-panel-${++counter}`;
  const trigger = h("button", {
    class: "emoji-trigger",
    type: "button",
    "aria-label": "Emoji ekle",
    title: "Emoji ekle",
    "aria-expanded": "false",
    "aria-controls": panelId,
  }, icon("smile", { size: 18 }));

  trigger.addEventListener("click", () => {
    if (openPanel?.trigger === trigger) {
      closeOpen();
      return;
    }
    closeOpen();
    // Yazı alanı odağı kaybetse de imlecin yerini (selectionStart) korur; emoji oraya eklenir
    const panel = buildPanel(field, panelId);
    document.body.append(panel);
    place(panel, trigger);

    const onDocClick = (event) => {
      if (!panel.contains(event.target) && !trigger.contains(event.target)) closeOpen();
    };
    const onKey = (event) => {
      if (event.key === "Escape") {
        closeOpen();
        trigger.focus();
      }
    };
    const onMove = () => place(panel, trigger);
    // Açan tıklama hemen kapatmasın diye bir sonraki turda dinlenir
    setTimeout(() => document.addEventListener("click", onDocClick));
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);

    openPanel = {
      panel,
      trigger,
      cleanup: () => {
        document.removeEventListener("click", onDocClick);
        document.removeEventListener("keydown", onKey);
        window.removeEventListener("resize", onMove);
        window.removeEventListener("scroll", onMove, true);
      },
    };
    trigger.setAttribute("aria-expanded", "true");
    panel.querySelector(".emoji-panel__emoji")?.focus();
  });

  return trigger;
}
