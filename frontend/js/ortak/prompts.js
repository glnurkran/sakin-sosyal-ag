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

/*
  Akış sonu kartının alt cümlesi: kullanıcıyı ekrandan hobisine geri gönderir.
  Başlık her sekmede aynıdır: "Bugünlük bu kadar."
*/
const END_TEXTS = {
  kitap: "Kitabına dönebilirsin.",
  muzik: "Kulaklığını takıp bir albümü baştan sona dinleyebilirsin.",
  spor: "Ayakkabılarını giyip kısa bir yürüyüşe çıkabilirsin.",
  "film-dizi": "Yarım kalan filmine dönebilirsin.",
};

// Arkadaşlarım sekmesi tüm hobileri kapsar; cümle de hobiden bağımsızdır
const FRIENDS_END_TEXT = "Ekranı bırakıp bir arkadaşınla yüz yüze konuşabilirsin.";

/** Akış sonu cümlesi; slug yoksa (Arkadaşlarım) genel cümle. */
export function endTextFor(slug) {
  return slug ? END_TEXTS[slug] ?? "Hobine dönebilirsin." : FRIENDS_END_TEXT;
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
