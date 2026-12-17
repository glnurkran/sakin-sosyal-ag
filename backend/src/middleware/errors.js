// Hata biçimi: { "error": { "code", "message", "fields"? } } (docs/api-sozlesmesi.md "Hata kodları")

export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

/** Alan hataları: ilk alanın mesajı genel mesaj olur, hepsi `fields` içinde döner. */
export function validationError(fields) {
  const first = Object.values(fields)[0];
  return new AppError(400, "VALIDATION", first, fields);
}

export const notFoundError = (message = "Aradığın şey bulunamadı.") => new AppError(404, "NOT_FOUND", message);
export const forbiddenError = (message = "Bu işlem için iznin yok.") => new AppError(403, "FORBIDDEN", message);
export const unauthorizedError = () => new AppError(401, "UNAUTHORIZED", "Devam etmek için giriş yapmalısın.");

/** Express 4 async hataları kendisi yakalamaz; async route'lar bununla sarılır. */
export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

/** /api altında eşleşmeyen her adres. */
export function apiNotFound(req, res, next) {
  next(notFoundError("Bu adres bulunamadı."));
}

// Express hata yakalayıcısını 4 parametresinden tanır; `next` kullanılmasa da durmalı.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    const error = { code: err.code, message: err.message };
    if (err.fields) error.fields = err.fields;
    return res.status(err.status).json({ error });
  }
  // express.static (ör. /uploads) olmayan dosya için 404 hatası iletir
  if (err.status === 404 || err.statusCode === 404) {
    return res.status(404).json({ error: { code: "NOT_FOUND", message: "Aradığın şey bulunamadı." } });
  }
  if (err.type === "entity.too.large") {
    return res.status(400).json({ error: { code: "VALIDATION", message: "Gönderdiğin veri çok büyük. Daha küçük bir görsel seçebilirsin." } });
  }
  if (err.type === "entity.parse.failed" || err.status === 400) {
    return res.status(400).json({ error: { code: "VALIDATION", message: "Gönderilen bilgi okunamadı." } });
  }
  console.error(err);
  res.status(500).json({ error: { code: "SERVER_ERROR", message: "Bir şeyler ters gitti. Biraz sonra tekrar deneyebilirsin." } });
}
