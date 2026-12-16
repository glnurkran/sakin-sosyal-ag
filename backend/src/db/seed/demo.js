// Demo verisinin tek kaynağı ön yüzdeki mock-data.js'tir; arka yüz aynı kişileri,
// arkadaşlıkları ve gönderileri kullanır. Böylece sahte sunucu ile gerçek sunucu aynı demoyu gösterir.
import { createSeedData, DEMO_PASSWORD } from "../../../../frontend/js/mock-data.js";

let cached = null;

/** Seed dosyalarının ortak kullandığı, aynı "şimdi" zamanına göre tarihlenmiş demo verisi. */
export function demoData() {
  if (!cached) cached = createSeedData(Date.now());
  return cached;
}

export { DEMO_PASSWORD };
