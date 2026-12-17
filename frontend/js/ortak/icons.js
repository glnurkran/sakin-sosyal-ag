/*
  Sade, tek renkli çizgi simgeler. Dışarıdan kütüphane yok; renkleri currentColor ile metinden alır,
  böylece aydınlık ve karanlık temada kendiliğinden doğru görünür.

  icon("bulb")               → arayüz simgesi (24×24 çizim, varsayılan 18 px)
  hobbyIcon("muzik", { size }) → hobi simgesi (48×48 çizim): kitap, nota, ayakkabı, film şeridi, iki kişi
*/

import { svg } from "./dom.js";

const UI_ICONS = {
  // Tepkiler
  "thumb-up": [
    "M7 11v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3",
    "M7 11l4-7a2 2 0 0 1 2.9 2.2L13 10h5.5a2 2 0 0 1 2 2.3l-1.2 6.5a2 2 0 0 1-2 1.7H7",
  ],
  bulb: [
    "M9 18h6",
    "M10 21h4",
    "M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z",
  ],
  bookmark: ["M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z"],
  // Yorum ve menü
  message: ["M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z"],
  dots: ["M5 12h.01", "M12 12h.01", "M19 12h.01"],
  edit: ["M4 20h4L19 9l-4-4L4 16v4z", "M13.5 6.5l4 4"],
  trash: ["M4 7h16", "M10 11v6", "M14 11v6", "M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12", "M9 7V4h6v3"],
  flag: ["M5 21V4", "M5 4h11l-2 4 2 4H5"],
  link: [
    "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1",
    "M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  ],
  // Profil ve arkadaşlık
  "user-plus": ["M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M3 21v-1a6 6 0 0 1 6-6h0a6 6 0 0 1 6 6v1", "M19 8v6", "M16 11h6"],
  "user-check": ["M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M3 21v-1a6 6 0 0 1 6-6h0a6 6 0 0 1 6 6v1", "M16 11l2 2 4-4"],
  "user-minus": ["M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M3 21v-1a6 6 0 0 1 6-6h0a6 6 0 0 1 6 6v1", "M16 11h6"],
  clock: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 7v5l3 2"],
  x: ["M6 6l12 12", "M18 6L6 18"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  smile: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M8.5 14.5s1.2 2 3.5 2 3.5-2 3.5-2", "M9 9.5h.01", "M15 9.5h.01"],
  heart: ["M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"],
  reply: ["M9 15L4 10l5-5", "M4 10h10a6 6 0 0 1 6 6v3"],
  circle: ["M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z"],
  eye: ["M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  "eye-off": [
    "M3 3l18 18",
    "M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4",
    "M6.6 6.7C4 8.4 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.3-.5 4.6-1.3",
    "M9.9 9.9a3 3 0 0 0 4.2 4.2",
  ],
  "chevron-down": ["M6 9l6 6 6-6"],
  logout: ["M14 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-3", "M9 12h12", "M18 9l3 3-3 3"],
  // Kaydetme ("sonra okuyacağım" kutusu), bildirim zili, fotoğraf
  save: ["M4 13h4l2 3h4l2-3h4", "M4 13l2.5-8h11L20 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-6z"],
  bell: ["M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z", "M10 20a2 2 0 0 0 4 0"],
  image: ["M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z", "M3 16l5-5 4 4 3-3 6 6", "M15.5 9.5h.01"],
};

const HOBBY_ICONS = {
  kitap: [
    "M24 12c-4-3-10-4-17-3v27c7-1 13 0 17 3 4-3 10-4 17-3V9c-7-1-13 0-17 3z",
    "M24 12v27",
  ],
  muzik: [
    "M19 34V12l18-4v22",
    "M19 18l18-4",
    "M14 39a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
    "M32 35a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  ],
  spor: [
    "M8 31c0-3 2-5 5-5h5l4-7 6 3c2 1 3 3 5 4l6 2c2 .7 3 2 3 4v3H8z",
    "M8 34h32",
    "M22 22l3 2M25 19.5l3 2",
  ],
  "film-dizi": [
    "M8 12h32v24H8z",
    "M14 12v24M34 12v24",
    "M8 18h6M8 24h6M8 30h6M34 18h6M34 24h6M34 30h6",
  ],
  arkadaslar: [
    "M17 22a6 6 0 1 0 0-12 6 6 0 0 0 0 12z",
    "M31 24a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
    "M6 38c0-6 5-11 11-11s11 5 11 11",
    "M27 30c1.2-.7 2.6-1 4-1 5 0 9 4 9 9",
  ],
};

function draw(paths, { viewBox, size, strokeWidth, className }) {
  return svg("svg", {
    class: className ?? "icon",
    viewBox,
    width: String(size),
    height: String(size),
    fill: "none",
    stroke: "currentColor",
    "stroke-width": String(strokeWidth),
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
    focusable: "false",
  }, ...paths.map((d) => svg("path", { d })));
}

export function icon(name, { size = 18, className } = {}) {
  // Üç nokta simgesi kalın çizilir ki noktalar görünsün
  const strokeWidth = name === "dots" ? 3 : 1.8;
  return draw(UI_ICONS[name] ?? [], { viewBox: "0 0 24 24", size, strokeWidth, className });
}

export function hobbyIcon(slug, { size = 16, className } = {}) {
  const paths = HOBBY_ICONS[slug] ?? HOBBY_ICONS.kitap;
  // 48'lik çizim küçük boyutta ince kalmasın diye çizgi kalınlığı boyuta göre ayarlanır
  const strokeWidth = size <= 20 ? 3.6 : 2;
  return draw(paths, { viewBox: "0 0 48 48", size, strokeWidth, className });
}
