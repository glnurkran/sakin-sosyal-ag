/*
  Profil kapakları: altı hazır desen. Fotoğraf yüklenmez; desenler burada çizilir, rengi temadan gelir.
  Sunucu yalnızca desenin adını saklar (backend/src/config.js, COVERS ile aynı liste).
  - renderCover(key)         → kapağı dolduran desen
  - createCoverPicker(key)   → profil düzenlemedeki seçim alanı
*/

import { h, svg } from "./dom.js";
import { hobbyIcon, icon } from "./icons.js";

export const COVERS = [
  { key: "yaprak", label: "Yaprak" },
  { key: "kitap", label: "Kitap" },
  { key: "muzik", label: "Müzik" },
  { key: "spor", label: "Spor" },
  { key: "film", label: "Film" },
  { key: "sade", label: "Sade" },
];

const TILE = { width: 128, height: 96 };
let counter = 0;

const line = (d) => svg("path", { d, fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" });

/** Motifi karoda yerine koyar: (x, y) sol üst köşe, kendi ortası etrafında döner. */
function at(x, y, size, turn, motif) {
  motif.removeAttribute("class");
  return svg("g", { transform: `translate(${x} ${y}) rotate(${turn} ${size / 2} ${size / 2})` }, motif);
}

const leaf = (length) => {
  const w = length * 0.28;
  return svg("g", {},
    svg("path", { d: `M0 0C${length * 0.25} ${-w} ${length * 0.7} ${-w} ${length} 0C${length * 0.7} ${w} ${length * 0.25} ${w} 0 0z`, fill: "currentColor", "fill-opacity": 0.35, stroke: "currentColor", "stroke-width": 1.4 }),
    line(`M0 0H${length * 0.84}`),
  );
};
const ball = () => svg("g", {},
  line("M30 15a15 15 0 1 1-30 0a15 15 0 0 1 30 0z"),
  line("M15 0v30M0 15h30M4.5 4.5c6 6 6 15 0 21M25.5 4.5c-6 6-6 15 0 21"),
);
const note = () => svg("g", {}, line("M10 22V3c2 5 9 5 9 11"), line("M10 22a5 5 0 1 1-10 0a5 5 0 0 1 10 0z"));
const play = () => svg("g", {}, line("M28 14a14 14 0 1 1-28 0a14 14 0 0 1 28 0z"), line("M11 8.5v11l9-5.5z"));

const MOTIFS = {
  yaprak: () => [at(14, 34, 0, -38, leaf(46)), at(70, 84, 0, -64, leaf(40)), at(88, 22, 0, 24, leaf(32)), at(24, 78, 0, 8, leaf(24))],
  kitap: () => [at(10, 8, 44, -8, hobbyIcon("kitap", { size: 44 })), at(80, 46, 30, 12, icon("bookmark", { size: 30 }))],
  muzik: () => [at(10, 10, 42, -8, hobbyIcon("muzik", { size: 42 })), at(86, 54, 24, 10, note())],
  spor: () => [at(8, 6, 46, -8, hobbyIcon("spor", { size: 46 })), at(82, 52, 30, 14, ball())],
  film: () => [at(8, 8, 44, -8, hobbyIcon("film-dizi", { size: 44 })), at(82, 54, 28, 0, play())],
  sade: () => [],
};

/** scale: küçük önizlemede desenin tamamı görünsün diye küçültülür. */
export function renderCover(key, { scale = 1 } = {}) {
  const id = `kapak-${++counter}`;
  const motifs = (MOTIFS[key] ?? MOTIFS.yaprak)();
  return svg("svg", { class: "cover", width: "100%", height: "100%", "aria-hidden": "true", focusable: "false" },
    svg("defs", {}, svg("pattern", { id, ...TILE, patternUnits: "userSpaceOnUse", patternTransform: `translate(0 4) scale(${scale})` }, ...motifs)),
    svg("rect", { width: "100%", height: "100%", fill: `url(#${id})` }),
  );
}

export function createCoverPicker(selected) {
  const error = h("span", { class: "field__error", role: "alert" });
  const inputs = [];
  const options = COVERS.map(({ key, label }) => {
    const id = `cover-${key}`;
    const input = h("input", { type: "radio", name: "cover", id, value: key, class: "visually-hidden" });
    input.checked = key === selected;
    input.addEventListener("change", () => { error.textContent = ""; });
    inputs.push(input);
    return h("li", { class: "cover-option" }, input,
      h("label", { for: id }, h("span", { class: "cover-option__preview" }, renderCover(key, { scale: 0.6 })), h("span", {}, label)),
    );
  });
  return {
    element: h("fieldset", { class: "field fieldset" },
      h("legend", { class: "field__label" }, "Profil kapağı"),
      h("span", { class: "field__hint" }, "Profilinin üst şeridinde görünür."),
      h("ul", { class: "cover-options", role: "list" }, options),
      error,
    ),
    getSelected: () => inputs.find((i) => i.checked)?.value,
    setError: (message) => { error.textContent = message ?? ""; },
  };
}
