import "dotenv/config";
import { db, DB_FILE } from "./db/connection.js";
import { ensureDatabase } from "./db/setup.js";
import { app, sessionStore } from "./app.js";

const port = Number(process.env.PORT) || 3000;

if (!process.env.SESSION_SECRET) {
  console.warn("Uyarı: .env içinde SESSION_SECRET yok; geçici bir anahtar kullanılıyor.");
}

// İlk çalıştırmada veritabanı boşsa şema ve demo verisi kurulur.
if (await ensureDatabase(db)) {
  console.log(`Veritabanı ilk kez kuruldu: ${DB_FILE}`);
}
sessionStore.prune();

app.listen(port, () => {
  console.log(`Sakin çalışıyor: http://localhost:${port}`);
});
