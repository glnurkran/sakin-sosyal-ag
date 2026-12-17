// npm run db:reset — veritabanını silip şema ve demo verisiyle baştan kurar.
import "dotenv/config";
import { db, DB_FILE } from "./connection.js";
import { resetDatabase } from "./setup.js";

const seeded = await resetDatabase(db);
db.close();

console.log(`Veritabanı hazır: ${DB_FILE}`);
console.log(`Demo verisi: ${seeded.join(", ")}`);
if (seeded.includes("02-kullanicilar.js")) console.log("Demo hesabı: deniz@ornek.com / sakin1234");
else console.log("Demo verisi kurulmadı (SEED_DEMO=false): veritabanı boş.");
