/*
  Alan kuralları: Kayıt, Giriş ve Profil düzenleme formları ile sahte sunucu (mock-server.js) bunları kullanır.
  Kurallar ve mesajlar backend/src/utils/validate.js ile aynıdır; sayılar backend/src/config.js'teki değerlerdir.
  Her check* fonksiyonu hata varsa mesajı, yoksa null döndürür.
*/

export const RULES = {
  MIN_NAME_LENGTH: 2,
  MAX_NAME_LENGTH: 50,
  MIN_USERNAME_LENGTH: 3,
  MAX_USERNAME_LENGTH: 20,
  MAX_EMAIL_LENGTH: 254,
  MIN_PASSWORD_LENGTH: 8,
  MAX_PASSWORD_LENGTH: 64,
  MAX_PASSWORD_BYTES: 72, // bcrypt sınırı
};

const NAME_PATTERN = /^\p{L}[\p{L}\p{M} .'’-]*$/u;

export function checkName(name) {
  const n = String(name ?? "").trim();
  if (!n) return "Adını yazmalısın.";
  if (n.length < RULES.MIN_NAME_LENGTH) return `Adın en az ${RULES.MIN_NAME_LENGTH} harf olmalı.`;
  if (n.length > RULES.MAX_NAME_LENGTH) return `Adın en fazla ${RULES.MAX_NAME_LENGTH} karakter olabilir.`;
  if (!NAME_PATTERN.test(n)) return "Adında yalnızca harf, boşluk ve . ' - kullanabilirsin.";
  return null;
}

export function checkUsername(username) {
  const u = String(username ?? "");
  if (!u) return "Kullanıcı adını yazmalısın.";
  if (/[çğıöşü]/.test(u)) return "Kullanıcı adında Türkçe karakter (ç, ğ, ı, ö, ş, ü) kullanamazsın.";
  if (!/^[a-z0-9_]*$/.test(u)) return "Kullanıcı adında yalnızca küçük harf, rakam ve _ kullanabilirsin.";
  if (!/^[a-z]/.test(u)) return "Kullanıcı adı bir harfle başlamalı.";
  if (u.length < RULES.MIN_USERNAME_LENGTH) return `Kullanıcı adı en az ${RULES.MIN_USERNAME_LENGTH} karakter olmalı.`;
  if (u.length > RULES.MAX_USERNAME_LENGTH) return `Kullanıcı adı en fazla ${RULES.MAX_USERNAME_LENGTH} karakter olabilir.`;
  return null;
}

const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)[a-z0-9._%+-]+(?<!\.)@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

/** Sunucuyla aynı kural; ön yüz ayrıca neyin eksik olduğunu söyleyen ipuçları verir (describeEmailProblem). */
export function checkEmail(email) {
  const e = String(email ?? "");
  if (!e) return "E-posta adresini yazmalısın.";
  if (e.length > RULES.MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(e)) return "Geçerli bir e-posta adresi yazmalısın.";
  return null;
}

/** Formda gösterilen, daha yol gösterici e-posta mesajı. */
export function describeEmailProblem(email) {
  const e = String(email ?? "").trim();
  const base = checkEmail(e);
  if (!base || !e) return base;
  if (/\s/.test(e)) return "E-posta adresinde boşluk olamaz.";
  if (/[çğıöşüÇĞİÖŞÜ]/.test(e)) return "E-posta adresinde Türkçe karakter (ç, ğ, ı, ö, ş, ü) olamaz.";
  const at = (e.match(/@/g) ?? []).length;
  if (at === 0) return "E-posta adresinde @ işareti olmalı (ör. ad@posta.com).";
  if (at > 1) return "E-posta adresinde yalnızca bir @ işareti olabilir.";
  const [local, domain] = e.split("@");
  if (!local) return "@ işaretinden önce adını yazmalısın (ör. ad@posta.com).";
  if (!domain) return "@ işaretinden sonra alan adı eksik (ör. posta.com).";
  if (!domain.includes(".")) return `Alan adının sonu eksik görünüyor (ör. ${domain}.com).`;
  if (!/\.[a-z]{2,}$/i.test(domain)) return "Alan adının uzantısı eksik ya da hatalı (ör. .com, .com.tr).";
  return base;
}

// Kolay tahmin edilen şifreler: tam eşleşenler, "kelime + birkaç rakam" biçimindekiler ve tekrar/sıra kalıpları
const COMMON_PASSWORDS = new Set([
  "abc12345", "abcd1234", "abc123456", "aa123456", "a1234567", "a12345678", "asd12345", "asd123456", "asdasd123",
  "q1w2e3r4", "q1w2e3r4t5", "1q2w3e4r", "1q2w3e4r5t", "1qaz2wsx", "qazwsxedc", "123qweasd", "qwe12345", "qwe123456",
  "123456abc", "12345678a", "123456789a",
]);
const COMMON_WORDS = new RegExp("^(?:" + [
  "password", "passw0rd", "p@ssw0rd", "qwerty", "qwertyui", "qwertyuiop", "asdf", "asdfgh", "asdfghjk", "asdfghjkl", "zxcvbnm",
  "welcome", "letmein", "iloveyou", "admin", "administrator", "sunshine", "princess", "football", "superman", "monkey", "dragon",
  "sifre", "şifre", "sifrem", "şifrem", "parola", "parolam", "deneme", "merhaba", "seniseviyorum", "askim", "aşkım",
  "galatasaray", "fenerbahce", "fenerbahçe", "besiktas", "beşiktaş", "trabzonspor", "istanbul", "turkiye", "türkiye", "sakin",
].join("|") + ")[0-9]{0,4}[.!?*]{0,2}$");
const SEQUENCES = ["01234567890123456789", "98765432109876543210", "abcdefghijklmnopqrstuvwxyz"];

function isCommonPassword(password) {
  const p = password.toLowerCase();
  return COMMON_PASSWORDS.has(p)
    || COMMON_WORDS.test(p)
    || /^(.{1,4})\1+$/u.test(p) // aaaaaaaa, 12121212, abcdabcd
    || SEQUENCES.some((seq) => seq.includes(p));
}

const byteLength = (text) => new TextEncoder().encode(text).length;

/**
 * Şifre gücü göstergesi: { level: 0–3, label }. Yalnızca yol gösterir, kaydı engellemez; kuralı checkPassword uygular.
 * Uzunluk en çok sayılan ölçüttür; karakter çeşitliliği yardımcı olur.
 */
export function passwordStrength(password) {
  const p = String(password ?? "");
  if (!p) return { level: 0, label: "" };
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\p{Nd}/u, /[^\p{L}\p{Nd}]/u].filter((re) => re.test(p)).length;
  const isWeak = p.length < RULES.MIN_PASSWORD_LENGTH || isCommonPassword(p) || new Set(p).size < 5
    || (/^\p{Nd}+$/u.test(p) && p.length < 12);
  if (isWeak) return { level: 1, label: "Zayıf" };
  if (p.length >= 14 || (p.length >= 10 && kinds >= 3)) return { level: 3, label: "Güçlü" };
  return { level: 2, label: "Orta" };
}

export function checkPassword(password) {
  if (typeof password !== "string" || !password) return "Şifreni yazmalısın.";
  if (password.length < RULES.MIN_PASSWORD_LENGTH) return `Şifren en az ${RULES.MIN_PASSWORD_LENGTH} karakter olmalı.`;
  if (password.length > RULES.MAX_PASSWORD_LENGTH) return `Şifren en fazla ${RULES.MAX_PASSWORD_LENGTH} karakter olabilir.`;
  if (byteLength(password) > RULES.MAX_PASSWORD_BYTES) return "Şifren biraz uzun oldu (Türkçe harfler daha çok yer tutar). Kısaltabilirsin.";
  if (isCommonPassword(password)) return "Bu şifre çok yaygın, kolay tahmin edilir. Başka bir şifre seçebilirsin.";
  return null;
}
