import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";
import { INVITE_CODE } from "../config.js";
import { db, stmt } from "../db/connection.js";
import { AppError, validationError } from "../middleware/errors.js";
import {
  normalizeEmail, normalizeUsername,
  checkName, checkUsername, checkEmail, checkPassword, checkHobbyIds,
} from "../utils/validate.js";

const BCRYPT_ROUNDS = 10;

const findByEmail = stmt("SELECT * FROM users WHERE email = ?");
const findByUsername = stmt("SELECT id FROM users WHERE username = ?");
const findById = stmt("SELECT * FROM users WHERE id = ?");
const insertUser = stmt("INSERT INTO users (name, username, email, password_hash) VALUES (?, ?, ?, ?)");
const insertUserHobby = stmt("INSERT INTO user_hobbies (user_id, hobby_id) VALUES (?, ?)");

const emailTaken = () => new AppError(409, "EMAIL_TAKEN", "Bu e-posta ile zaten bir hesap var.");
const usernameTaken = () => new AppError(409, "USERNAME_TAKEN", "Bu kullanıcı adı alınmış, başka bir tane deneyebilirsin.");

// E-posta bulunamasa da şifre karşılaştırması yapılır; yanıt süresi hesabın var olup olmadığını ele vermez.
const DUMMY_HASH = bcrypt.hashSync("sakin-olmayan-hesap", BCRYPT_ROUNDS);

export const getUserById = (id) => findById.get(id);

/** Davet kodu karşılaştırması (büyük/küçük harf ve baştaki/sondaki boşluk önemsiz, sabit süreli). */
function inviteMatches(value) {
  const given = Buffer.from(String(value ?? "").trim().toUpperCase());
  const expected = Buffer.from(INVITE_CODE.toUpperCase());
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** POST /api/auth/register gövdesini doğrular, kullanıcıyı ve hobilerini kaydeder. */
export async function registerUser(body) {
  const name = String(body.name ?? "").trim();
  const username = normalizeUsername(body.username);
  const email = normalizeEmail(body.email);

  const fields = {};
  const nameError = checkName(name);
  if (nameError) fields.name = nameError;
  const usernameError = checkUsername(username);
  if (usernameError) fields.username = usernameError;
  const emailError = checkEmail(email);
  if (emailError) fields.email = emailError;
  const passwordError = checkPassword(body.password, { username, email });
  if (passwordError) fields.password = passwordError;
  const hobbyError = checkHobbyIds(body.hobby_ids);
  if (hobbyError) fields.hobby_ids = hobbyError;
  if (INVITE_CODE && !inviteMatches(body.invite_code)) {
    fields.invite_code = "Davet kodu hatalı. Kodu seni davet eden kişiden alabilirsin.";
  }
  if (Object.keys(fields).length) throw validationError(fields);

  if (findByEmail.get(email)) throw emailTaken();
  if (findByUsername.get(username)) throw usernameTaken();

  const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
  const hobbyIds = body.hobby_ids.map(Number);

  try {
    const userId = db.transaction(() => {
      const { lastInsertRowid } = insertUser.run(name, username, email, passwordHash);
      for (const hobbyId of hobbyIds) insertUserHobby.run(lastInsertRowid, hobbyId);
      return Number(lastInsertRowid);
    })();
    return getUserById(userId);
  } catch (err) {
    // Aynı anda gelen iki kayıtta benzersizlik kuralı son sözü söyler.
    if (err.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw String(err.message).includes("users.email") ? emailTaken() : usernameTaken();
    }
    throw err;
  }
}

/** E-posta ve şifreyi doğrular; doğruysa kullanıcıyı döndürür. */
export async function verifyLogin(body) {
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !password) throw validationError({ email: "E-posta ve şifreni yazmalısın." });

  const user = findByEmail.get(email);
  const matches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !matches) throw new AppError(401, "INVALID_CREDENTIALS", "E-posta ya da şifre hatalı.");
  return user;
}
