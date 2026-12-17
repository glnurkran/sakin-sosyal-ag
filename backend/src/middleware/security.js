// Güvenlik başlıkları ve deneme sınırı. Ek paket kullanılmaz.
import { AppError } from "./errors.js";
import { PUBLIC_MODE } from "../config.js";

// İçerik güvenlik politikası: betik yalnızca kendi dosyalarımızdan; yazı tipleri Google Fonts'tan;
// görseller kendi sunucumuz, data: (fotoğraflar), blob: (fotoğraf hazırlama) ve https bağlantıları.
// Stil özniteliklerine izin verilir (sayfalarda style="" kullanılıyor). Geliştirmede stil rehberinin
// satır içi betiği çalışsın diye yalnızca herkese açık modda gönderilir.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export function securityHeaders(req, res, next) {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
  if (PUBLIC_MODE) res.set("Content-Security-Policy", CSP);
  next();
}

// Herkese açık modda yalnızca geliştirmede işe yarayan dosyalar dağıtılmaz:
// sahte sunucu ve demo verisi (demo şifresini içerir) ile stil rehberi.
const DEV_ONLY_FILES = new Set(["/js/mock-server.js", "/js/mock-data.js", "/stil-rehberi.html"]);

export function hideDevFiles(req, res, next) {
  if (PUBLIC_MODE && DEV_ONLY_FILES.has(req.path)) return res.status(404).end();
  next();
}

/**
 * Basit, bellekte tutulan deneme sayacı (IP başına, sabit pencere).
 * hit(key) sayar; blocked(key) sınır aşıldıysa kalan saniyeyi, aşılmadıysa 0 döndürür; clear(key) sıfırlar.
 * Sunucu yeniden başlayınca sayaçlar sıfırlanır; tek sunuculu küçük bir kurulum için yeterli.
 */
export function createLimiter({ max, windowMs }) {
  const hits = new Map();
  const entry = (key, now) => {
    let e = hits.get(key);
    if (!e || e.resetAt <= now) {
      e = { count: 0, resetAt: now + windowMs };
      hits.set(key, e);
    }
    return e;
  };
  return {
    hit(key) {
      entry(key, Date.now()).count += 1;
      if (hits.size > 5000) {
        const now = Date.now();
        for (const [k, e] of hits) if (e.resetAt <= now) hits.delete(k);
      }
    },
    blocked(key) {
      const now = Date.now();
      const e = entry(key, now);
      return e.count >= max ? Math.ceil((e.resetAt - now) / 1000) : 0;
    },
    clear(key) {
      hits.delete(key);
    },
  };
}

export function tooManyRequests(res, retryAfterSeconds) {
  res.set("Retry-After", String(retryAfterSeconds));
  return new AppError(429, "TOO_MANY_REQUESTS", "Çok fazla deneme yaptın. Biraz bekleyip tekrar deneyebilirsin.");
}
