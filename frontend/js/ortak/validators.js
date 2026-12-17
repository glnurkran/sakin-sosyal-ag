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

const COMMON_PASSWORDS = new Set([
  "password1", "password123", "passw0rd", "qwerty123", "qwerty1234", "asdf1234", "asd12345", "abc12345",
  "abcd1234", "aa123456", "a1234567", "a12345678", "q1w2e3r4", "1q2w3e4r", "1qaz2wsx", "welcome1", "letmein1",
  "sifre123", "sifre1234", "parola123", "sakin123", "sakin1234", "deneme123", "deneme1234", "galatasaray1",
  "fenerbahce1", "besiktas1", "trabzonspor1", "istanbul34", "turkiye123",
]);

const byteLength = (text) => new TextEncoder().encode(text).length;

/** Şifre kutusunun altındaki kontrol listesi: her madde karşılanınca işaretlenir. */
export function passwordChecklist(password) {
  const p = String(password ?? "");
  return [
    { label: `En az ${RULES.MIN_PASSWORD_LENGTH} karakter`, ok: p.length >= RULES.MIN_PASSWORD_LENGTH },
    { label: "Bir büyük harf", ok: /\p{Lu}/u.test(p) },
    { label: "Bir küçük harf", ok: /\p{Ll}/u.test(p) },
    { label: "Bir rakam", ok: /\p{Nd}/u.test(p) },
  ];
}

export function checkPassword(password, { username = "", email = "" } = {}) {
  if (typeof password !== "string" || !password) return "Şifreni yazmalısın.";
  if (password.length < RULES.MIN_PASSWORD_LENGTH) return `Şifren en az ${RULES.MIN_PASSWORD_LENGTH} karakter olmalı.`;
  if (password.length > RULES.MAX_PASSWORD_LENGTH || byteLength(password) > RULES.MAX_PASSWORD_BYTES) {
    return `Şifren en fazla ${RULES.MAX_PASSWORD_LENGTH} karakter olabilir.`;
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
