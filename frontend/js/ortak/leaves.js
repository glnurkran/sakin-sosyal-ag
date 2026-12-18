/*
  Arka plan yaprakları: sayfanın köşelerinde soluk, ince çizgili yaprak dalları (tamamen süs).
  renderLeaves("auth") → giriş sayfası; dar ekranda da küçük ve daha soluk görünür
  renderLeaves("page") → üst menüsü olan bütün sayfalar (header.js çağırır); geniş ekranda yazı sütununun
                         dışındaki boşluklarda, dar ekranda köşelerde küçük ve çok soluk
  - İçeriğin arkasında durur, tıklamaları engellemez, ekran okuyucu okumaz.
  - Renk tokens.css'teki --color-leaf'ten gelir; salınım CSS'tedir ve hareket azaltma ayarında durur.
*/

import { h, svg } from "./dom.js";

const VIEW = { width: 320, height: 420 };

/** Dalın sapı: kökten (sol alt) uca (sağ üst) ikinci dereceden eğri. */
const STEM = { from: [34, 420], bend: [52, 210], to: [236, 52] };

function pointAt(t) {
  const u = 1 - t;
  const at = (i) => u * u * STEM.from[i] + 2 * u * t * STEM.bend[i] + t * t * STEM.to[i];
  const slope = (i) => 2 * u * (STEM.bend[i] - STEM.from[i]) + 2 * t * (STEM.to[i] - STEM.bend[i]);
  return { x: at(0), y: at(1), angle: (Math.atan2(slope(1), slope(0)) * 180) / Math.PI };
}

/** Tek yaprak: dolgu, kenar çizgisi ve orta damar. */
function leaf(t, turn, length) {
  const { x, y, angle } = pointAt(t);
  const w = length * 0.27;
  const n = (value) => value.toFixed(1);
  return svg("g", { transform: `translate(${n(x)} ${n(y)}) rotate(${n(angle + turn)})` },
    svg("path", { class: "leaf__blade", d: `M0 0C${n(length * 0.22)} ${n(-w)} ${n(length * 0.68)} ${n(-w)} ${n(length)} 0C${n(length * 0.7)} ${n(w * 0.8)} ${n(length * 0.25)} ${n(w * 0.85)} 0 0z` }),
    svg("path", { class: "leaf__vein", d: `M0 0Q${n(length * 0.5)} ${n(-w * 0.14)} ${n(length * 0.86)} 0` }),
  );
}

function branch(className, pairs) {
  const leaves = [];
  for (let i = 0; i < pairs; i += 1) {
    const t = 0.2 + (i / pairs) * 0.74;
    const length = 92 - (i / pairs) * 44; // uca doğru küçülür
    leaves.push(leaf(t, -50 + i * 2, length), leaf(t + 0.05, 46 - i * 2, length * 0.94));
  }
  leaves.push(leaf(1, 0, 46));
  return svg("svg", { class: `leaf-branch ${className}`, viewBox: `0 0 ${VIEW.width} ${VIEW.height}`, focusable: "false" },
    svg("path", { class: "leaf__vein", d: `M${STEM.from.join(" ")}Q${STEM.bend.join(" ")} ${STEM.to.join(" ")}` }),
    ...leaves,
  );
}

const corner = (position) =>
  h("div", { class: `leaves__corner leaves__corner--${position}` },
    branch("leaf-branch--main", 6),
    branch("leaf-branch--side", 4),
  );

export function renderLeaves(variant) {
  if (document.querySelector(".leaves")) return; // menü yeniden çizilince ikinci kez eklenmesin
  const leaves = h("div", { class: `leaves leaves--${variant}`, "aria-hidden": "true" }, corner("start"), corner("end"));
  // Salınım saate bağlıdır: yeni sayfada baştan başlamaz, kaldığı yerden sürer.
  // 96 sn, iki salınım süresinin (gidiş dönüş 16 ve 24 sn) ortak katıdır.
  leaves.style.setProperty("--leaf-clock", `${-(Date.now() % 96000) / 1000}s`);
  document.body.prepend(leaves);
}
