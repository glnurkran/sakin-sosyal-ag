// Kötü kelime süzgeci: gönderi ve yorumda uygulanır (rehber 7. bölüm).
// Liste kısa ve ılımlıdır; ön yüzdeki sahte sunucuyla aynı kelimeler. Genişletmek için diziye eklemek yeterli.
export const BAD_WORDS = ["aptal", "salak", "gerizekalı"];

const lower = (text) => String(text ?? "").toLocaleLowerCase("tr-TR");

/**
 * Metinde uygunsuz bir kelime var mı? Türkçe büyük/küçük harf (İ/i, I/ı) doğru işlenir.
 * Kelime, metindeki bir sözcüğün başında geçiyorsa yakalanır ("Aptalsın", "salak!"),
 * başka bir sözcüğün ortasında geçiyorsa yanlış alarm verilmez.
 */
export function containsBadWord(text) {
  const words = lower(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.some((word) => BAD_WORDS.some((bad) => word.startsWith(bad)));
}
