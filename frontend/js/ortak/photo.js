/*
  Profil ve gönderi fotoğrafı hazırlama
  Kullanıcının seçtiği görsel tarayıcıda ortadan kare kırpılır, 256×256 JPEG'e küçültülür
  ve metin (data URL) olarak photo_url alanında gönderilir. Böylece arka yüzün ayrı bir
  dosya yükleme sistemine ihtiyacı olmaz (bkz. docs/api-sozlesmesi.md, photo_url).
*/

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_BYTES = 10 * 1024 * 1024; // seçilen ham dosya en fazla 10 MB
const OUTPUT_SIZE = 256;
const OUTPUT_QUALITY = 0.85;

export class PhotoError extends Error {}

export async function prepareProfilePhoto(file) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new PhotoError("Yalnızca JPG, PNG veya WEBP görseller seçilebilir.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new PhotoError("Bu görsel çok büyük (en fazla 10 MB). Daha küçük bir görsel seçebilirsin.");
  }

  const image = await loadImage(file);
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const sx = (image.naturalWidth - side) / 2;
  const sy = (image.naturalHeight - side) / 2;

  const canvas = document.createElement("canvas");
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFFFFF"; // saydam PNG'lerin arkası beyaz olsun
  ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  ctx.drawImage(image, sx, sy, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  return canvas.toDataURL("image/jpeg", OUTPUT_QUALITY);
}

/*
  Gönderi fotoğrafı: kırpılmaz, oranı korunur; en uzun kenarı en fazla 1280 px JPEG'e küçültülür.
  Sunucu sınırı (MAX_POST_IMAGE_CHARS, 700 000 karakter) aşılırsa daha küçük ve sıkıştırılmış denenir.
*/
const POST_MAX_CHARS = 700000;
const POST_STEPS = [
  { side: 1280, quality: 0.82 },
  { side: 1080, quality: 0.75 },
  { side: 860, quality: 0.7 },
];

export async function preparePostPhoto(file) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new PhotoError("Yalnızca JPG, PNG veya WEBP görseller seçilebilir.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new PhotoError("Bu görsel çok büyük (en fazla 10 MB). Daha küçük bir görsel seçebilirsin.");
  }

  const image = await loadImage(file);
  for (const { side, quality } of POST_STEPS) {
    const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF"; // saydam PNG'lerin arkası beyaz olsun
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(image, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= POST_MAX_CHARS) return dataUrl;
  }
  throw new PhotoError("Bu görsel küçültülemedi. Başka bir görsel seçebilirsin.");
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new PhotoError("Bu görsel açılamadı. Başka bir görsel deneyebilirsin.")); };
    img.src = url;
  });
}
