/*
  Yazma alanındaki davet cümleleri ve selamlama.
  Cümleler hobiye göre değişir; amaç "bir şey paylaş" baskısı değil, hobine dair küçük bir soru.
*/

const HOBBY_PROMPTS = {
  kitap: "Bugün hangi sayfada kaldın?",
  muzik: "Bugün hangi şarkı aklında kaldı?",
  spor: "Bugün nasıl hareket ettin?",
  "film-dizi": "Bugün ne izledin, aklında ne kaldı?",
};

const DEFAULT_PROMPT = "Bugün ne okudun, dinledin, izledin?";

/** Hobi slug'ına göre davet cümlesi; slug yoksa genel cümle. */
export function promptFor(slug) {
  return HOBBY_PROMPTS[slug] ?? DEFAULT_PROMPT;
}

/** Günün saatine göre selamlama: "İyi akşamlar, Deniz" */
export function greetingFor(name, date = new Date()) {
  const hour = date.getHours();
  let greeting = "İyi geceler";
  if (hour >= 5 && hour < 12) greeting = "Günaydın";
  else if (hour >= 12 && hour < 18) greeting = "İyi günler";
  else if (hour >= 18 && hour < 23) greeting = "İyi akşamlar";
  const firstName = String(name ?? "").trim().split(/\s+/)[0];
  return firstName ? `${greeting}, ${firstName}` : greeting;
}
