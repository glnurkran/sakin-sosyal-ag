// npm run canli:kur — canlı test ortamının ayar dosyasını (.env.canli) bir kez oluşturur.
// Dosya zaten varsa dokunmaz; yalnızca davet kodunu ve sonraki adımları gösterir.
// .env.canli depoya girmez (.gitignore: .env.*): içinde oturum anahtarı ve davet kodu var.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes, randomInt } from "node:crypto";

const FILE = new URL("../.env.canli", import.meta.url);

// Karışmayan harf ve rakamlar (0/O, 1/I/L yok): sözlü ya da mesajla rahat paylaşılır
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const code = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

if (!existsSync(FILE)) {
  const lines = [
    "# Sakin — canlı test ortamı (npm run canli). Depoya girmez.",
    "PORT=3100",
    "DB_PATH=./data/canli.db",
    "SEED_DEMO=false",
    "PUBLIC_MODE=true",
    `SESSION_SECRET=${randomBytes(48).toString("hex")}`,
    `INVITE_CODE=SAKIN-${code()}`,
    "",
  ];
  writeFileSync(FILE, lines.join("\n"), { encoding: "utf8", flag: "wx" });
  console.log("Canlı test ortamının ayar dosyası oluşturuldu: backend/.env.canli");
} else {
  console.log("Canlı test ortamının ayar dosyası zaten var: backend/.env.canli");
}

const invite = /^INVITE_CODE=(.*)$/m.exec(readFileSync(FILE, "utf8"))?.[1]?.trim();
console.log(`\nDavet kodu: ${invite || "(boş: herkes kayıt olabilir)"}`);
console.log("\nSonraki adımlar:");
console.log("  1. npm run canli        → sunucu http://localhost:3100 adresinde, demo verisi olmadan açılır");
console.log("  2. npm run canli:tunel  → ayrı bir terminalde; çıkan https://...trycloudflare.com adresini arkadaşlarına gönder");
