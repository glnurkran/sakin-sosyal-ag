import "dotenv/config";
import { db, DB_FILE } from "./db/connection.js";
import { ensureDatabase } from "./db/setup.js";
import { app, sessionStore } from "./app.js";
import { INVITE_CODE, PUBLIC_MODE, SEED_DEMO } from "./config.js";

const port = Number(process.env.PORT) || 3000;

const secret = process.env.SESSION_SECRET ?? "";
if (PUBLIC_MODE && (secret.length < 32 || secret === "degistir")) {
  // İnternete açık bir sunucu tahmin edilebilir bir oturum anahtarıyla açılmaz.
  console.error("Herkese açık modda en az 32 karakterlik bir SESSION_SECRET gerekir (npm run canli:kur bunu oluşturur).");
  process.exit(1);
}
if (!secret) {
  console.warn("Uyarı: .env içinde SESSION_SECRET yok; geçici bir anahtar kullanılıyor.");
}
if (PUBLIC_MODE && !INVITE_CODE) {
  console.warn("Uyarı: INVITE_CODE boş; bağlantıyı bilen herkes kayıt olabilir.");
}

// İlk çalıştırmada veritabanı boşsa şema ve demo verisi kurulur.
if (await ensureDatabase(db)) {
  console.log(`Veritabanı ilk kez kuruldu: ${DB_FILE}`);
}
sessionStore.prune();

app.listen(port, () => {
  console.log(`Sakin çalışıyor: http://localhost:${port}`);
  console.log(`Veritabanı: ${DB_FILE} · demo verisi ${SEED_DEMO ? "açık" : "kapalı"}${PUBLIC_MODE ? " · herkese açık mod" : ""}`);
});
