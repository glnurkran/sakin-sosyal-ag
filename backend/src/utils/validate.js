// Alan doğrulamaları. Mesajlar ön yüzdeki sahte sunucuyla (frontend/js/mock-server.js) aynıdır;
// her fonksiyon hata varsa mesajı, yoksa null döndürür.
import { stmt } from "../db/connection.js";
import { isStoredUrl } from "../services/images.service.js";
import {
  MIN_HOBBIES, MAX_HOBBIES, MIN_PASSWORD_LENGTH, MAX_NAME_LENGTH,
} from "../config.js";

const hobbyExists = stmt("SELECT 1 FROM hobbies WHERE id = ?");

/** Kullanıcı adı ve e-posta küçük harfe çevrilerek saklanır (rehber 5. bölüm). */
export const normalizeUsername = (value) => String(value ?? "").trim().toLowerCase();
export const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();

export function checkName(name) {
  const n = String(name ?? "").trim();
  return n.length >= 1 && n.length <= MAX_NAME_LENGTH ? null : `Adın 1–${MAX_NAME_LENGTH} karakter olmalı.`;
}

export function checkUsername(username) {
  return /^[a-z0-9_]{3,20}$/.test(username)
    ? null
    : "Kullanıcı adı 3–20 karakter olmalı; küçük harf, rakam ve _ kullanabilirsin.";
}

export function checkEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? null : "Geçerli bir e-posta adresi yazmalısın.";
}

export function checkPassword(password) {
  return typeof password === "string" && password.length >= MIN_PASSWORD_LENGTH
    ? null
    : `Şifren en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
}

export function checkHobbyIds(hobbyIds) {
  if (!Array.isArray(hobbyIds)) return "Hobilerini seçmelisin.";
  const ids = hobbyIds.map(Number);
  if (!ids.every(Number.isInteger)) return "Geçersiz bir hobi seçildi.";
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) return "Aynı hobiyi iki kez seçemezsin.";
  if (unique.length < MIN_HOBBIES || unique.length > MAX_HOBBIES) {
    return `${MIN_HOBBIES} ile ${MAX_HOBBIES} arasında hobi seçebilirsin.`;
  }
  if (!unique.every((id) => hobbyExists.get(id))) return "Geçersiz bir hobi seçildi.";
  return null;
}

const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const IMAGE_LINK = /^https?:\/\/\S+$/i;

/**
 * Görsel alanı (profil fotoğrafı, gönderi fotoğrafı): null/boş → kaldır; aksi hâlde
 * data:image/(jpeg|png|webp);base64,… (yeni yükleme), http(s) bağlantısı ya da bu sunucuda kayıtlı
 * "/uploads/…" yolu (ön yüz değişmemiş fotoğrafı geri gönderir), en fazla maxChars karakter.
 * { value } ya da { error } döner. Kayıtlı yolun kişinin kendi fotoğrafı olduğunu çağıran kontrol eder.
 */
export function checkImage(raw, maxChars) {
  const value = raw ? String(raw) : null;
  if (!value) return { value: null };
  if (isStoredUrl(value)) return { value };
  if (!IMAGE_DATA_URL.test(value) && !IMAGE_LINK.test(value)) {
    return { error: "Bu fotoğraf kaydedilemedi. Başka bir görsel seçebilirsin." };
  }
  if (value.length > maxChars) return { error: "Fotoğraf çok büyük. Daha küçük bir görsel seçebilirsin." };
  return { value };
}
