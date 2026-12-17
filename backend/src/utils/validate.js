// Alan doğrulamaları. Mesajlar ön yüzdeki sahte sunucuyla (frontend/js/mock-server.js) aynıdır;
// her fonksiyon hata varsa mesajı, yoksa null döndürür.
import { stmt } from "../db/connection.js";
import { isStoredUrl } from "../services/images.service.js";
import {
  MIN_HOBBIES, MAX_HOBBIES, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH,
  MIN_NAME_LENGTH, MAX_NAME_LENGTH, MIN_USERNAME_LENGTH, MAX_USERNAME_LENGTH, MAX_EMAIL_LENGTH,
} from "../config.js";

const hobbyExists = stmt("SELECT 1 FROM hobbies WHERE id = ?");

/** Kullanıcı adı ve e-posta küçük harfe çevrilerek saklanır (rehber 5. bölüm). */
export const normalizeUsername = (value) => String(value ?? "").trim().toLowerCase();
export const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();

// Ad: harfle başlar; harf, boşluk, nokta, kesme işareti ve kısa çizgi (ör. "Ayşe Nur", "O'Neil", "Ali-Can")
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'’-]*$/u;

export function checkName(name) {
  const n = String(name ?? "").trim();
  if (!n) return "Adını yazmalısın.";
  if (n.length < MIN_NAME_LENGTH) return `Adın en az ${MIN_NAME_LENGTH} harf olmalı.`;
  if (n.length > MAX_NAME_LENGTH) return `Adın en fazla ${MAX_NAME_LENGTH} karakter olabilir.`;
  if (!NAME_PATTERN.test(n)) return "Adında yalnızca harf, boşluk ve . ' - kullanabilirsin.";
  return null;
}

export function checkUsername(username) {
  const u = String(username ?? "");
  if (!u) return "Kullanıcı adını yazmalısın.";
  if (/[çğıöşü]/.test(u)) return "Kullanıcı adında Türkçe karakter (ç, ğ, ı, ö, ş, ü) kullanamazsın.";
  if (!/^[a-z0-9_]*$/.test(u)) return "Kullanıcı adında yalnızca küçük harf, rakam ve _ kullanabilirsin.";
  if (!/^[a-z]/.test(u)) return "Kullanıcı adı bir harfle başlamalı.";
  if (u.length < MIN_USERNAME_LENGTH) return `Kullanıcı adı en az ${MIN_USERNAME_LENGTH} karakter olmalı.`;
  if (u.length > MAX_USERNAME_LENGTH) return `Kullanıcı adı en fazla ${MAX_USERNAME_LENGTH} karakter olabilir.`;
  return null;
}

// yerel@alan.uzantı: ASCII harf/rakam; noktayla başlayıp bitmez, art arda nokta yok, uzantı en az 2 harf
const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)[a-z0-9._%+-]+(?<!\.)@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

export function checkEmail(email) {
  const e = String(email ?? "");
  if (!e) return "E-posta adresini yazmalısın.";
  if (e.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(e)) return "Geçerli bir e-posta adresi yazmalısın.";
  return null;
}

// Tahmini kolay şifreler (küçük harfe çevrilmiş hâlleri); büyük/küçük harf + rakam kuralına uyanlar seçildi
const COMMON_PASSWORDS = new Set([
  "password1", "password123", "passw0rd", "qwerty123", "qwerty1234", "asdf1234", "asd12345", "abc12345",
  "abcd1234", "aa123456", "a1234567", "a12345678", "q1w2e3r4", "1q2w3e4r", "1qaz2wsx", "welcome1", "letmein1",
  "sifre123", "sifre1234", "parola123", "sakin123", "sakin1234", "deneme123", "deneme1234", "galatasaray1",
  "fenerbahce1", "besiktas1", "trabzonspor1", "istanbul34", "turkiye123",
]);

/**
 * Şifre kuralları: 8–64 karakter (en fazla 72 bayt), en az bir küçük harf, bir büyük harf ve bir rakam;
 * kullanıcı adını ya da e-postanın @ öncesini içermez; yaygın şifrelerden biri değildir.
 */
export function checkPassword(password, { username = "", email = "" } = {}) {
  if (typeof password !== "string" || !password) return "Şifreni yazmalısın.";
  if (password.length < MIN_PASSWORD_LENGTH) return `Şifren en az ${MIN_PASSWORD_LENGTH} karakter olmalı.`;
  if (password.length > MAX_PASSWORD_LENGTH || Buffer.byteLength(password) > 72) {
    return `Şifren en fazla ${MAX_PASSWORD_LENGTH} karakter olabilir.`;
  }
  if (!/\p{Ll}/u.test(password)) return "Şifrende en az bir küçük harf olmalı.";
  if (!/\p{Lu}/u.test(password)) return "Şifrende en az bir büyük harf olmalı.";
  if (!/\p{Nd}/u.test(password)) return "Şifrende en az bir rakam olmalı.";
  const lower = password.toLocaleLowerCase("tr-TR");
  const personal = [username, String(email).split("@")[0]]
    .map((part) => String(part ?? "").toLocaleLowerCase("tr-TR"))
    .filter((part) => part.length >= 3);
  if (personal.some((part) => lower.includes(part))) return "Şifren kullanıcı adını ya da e-postanı içermemeli.";
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return "Bu şifre çok yaygın, kolay tahmin edilir. Başka bir şifre seçebilirsin.";
  return null;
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
