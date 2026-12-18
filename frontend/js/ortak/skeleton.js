/*
  Yüklenme taslağı: içerik gelene kadar yerini tutan soluk bloklar. Işıltı ya da yanıp sönme yok.
  showSkeleton(el, "rows" | "posts" | "profile" | "list" | "form" | "composer")
  İlk 120 ms görünmez (yanıt hızlıysa hiç görülmez) ama yeri ayrılmıştır; sayfa aşağı kaymaz.
*/

import { h, replaceChildren } from "./dom.js";

const bar = (size = "") => h("span", { class: `skeleton__bar ${size}` });
const person = () => h("div", { class: "skeleton__person" },
  h("span", { class: "skeleton__avatar" }),
  h("div", { class: "skeleton__lines" }, bar("skeleton__bar--short"), bar("skeleton__bar--tiny")),
);
const times = (n, make) => Array.from({ length: n }, make);

const KINDS = {
  rows: () => h("div", { class: "card card--compact" }, bar("skeleton__bar--short"), times(2, person)),
  list: () => times(4, person),
  posts: () => times(3, () => h("div", { class: "card" }, person(), bar(), bar(), bar("skeleton__bar--short"))),
  profile: () => h("div", { class: "card skeleton__profile" }, h("span", { class: "skeleton__cover" }), person(), bar(), bar("skeleton__bar--short")),
  form: () => h("div", { class: "card" }, times(4, () => [bar("skeleton__bar--tiny"), h("span", { class: "skeleton__input" })])),
  composer: () => h("div", { class: "composer skeleton__composer" }, bar("skeleton__bar--short"), h("span", { class: "skeleton__input" }), bar("skeleton__bar--short")),
};

export function skeleton(kind) {
  return h("div", { class: "skeleton", "aria-busy": "true" },
    h("span", { class: "visually-hidden" }, "Yükleniyor…"),
    h("div", { class: "skeleton__body", "aria-hidden": "true" }, KINDS[kind]()),
  );
}

export const showSkeleton = (el, kind) => replaceChildren(el, skeleton(kind));
