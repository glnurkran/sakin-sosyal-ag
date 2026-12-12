/*
  Günlük hak göstergesi: "Bugün 1/2 hakkın kaldı"
  Kalan haklar dolu daire olarak önce, kullanılanlar boş daire olarak sonra gelir.
*/

import { h } from "./dom.js";

export function quotaText(quota) {
  return `Bugün ${quota.left}/${quota.limit} hakkın kaldı`;
}

export function renderQuota(quota, text = quotaText(quota)) {
  const pips = [];
  for (let i = 0; i < quota.limit; i += 1) {
    pips.push(h("span", { class: i < quota.left ? "quota__pip" : "quota__pip quota__pip--used" }));
  }
  return h("span", { class: "quota" }, h("span", { class: "quota__pips", "aria-hidden": "true" }, pips), text);
}

export const DAILY_LIMIT_MESSAGE = "Bugünkü hakların doldu, yarın görüşürüz.";
