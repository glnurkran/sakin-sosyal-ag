/*
  Metin ve tarih biçimleri: tüm ekranlarda aynı dil.
*/

/** Bildirimdeki alıntı: sunucu ilk 80 karakteri yollar; kesilmişse sonuna üç nokta konur. */
export function quote(excerpt) {
  const text = excerpt ?? "";
  return `“${text.length >= 80 ? `${text.trimEnd()}…` : text}”`;
}

/** Tepki bildiriminin cümlesi: "Ayşe gönderini önerdi" */
export const REACTION_NOTES = {
  onerdim: "gönderini önerdi",
  ilham_aldim: "gönderinden ilham aldı",
  denemek_istiyorum: "gönderindekini denemek istiyor",
};

export const REACTIONS = [
  { type: "onerdim", label: "Önerdim" },
  { type: "ilham_aldim", label: "İlham aldım" },
  { type: "denemek_istiyorum", label: "Denemek istiyorum" },
];

/** "Deniz Arslan" → "DA" */
export function initials(name) {
  return String(name ?? "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toLocaleUpperCase("tr-TR"))
    .join("");
}

const dateFormat = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long" });
const dateFormatWithYear = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" });
const fullFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long", timeStyle: "short" });

/** "az önce", "12 dakika önce", "3 saat önce", "dün", "4 gün önce", "2 Aralık" */
export function relativeTime(iso, now = new Date()) {
  const date = new Date(iso);
  const minutes = Math.floor((now - date) / 60000);
  if (minutes < 1) return "az önce";
  if (minutes < 60) return `${minutes} dakika önce`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "dün";
  if (days < 7) return `${days} gün önce`;
  return date.getFullYear() === now.getFullYear() ? dateFormat.format(date) : dateFormatWithYear.format(date);
}

/** Üzerine gelince görünen tam tarih: "13 Aralık 2026 14:30" */
export function fullDate(iso) {
  return fullFormat.format(new Date(iso));
}
