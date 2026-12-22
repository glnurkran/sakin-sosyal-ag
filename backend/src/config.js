// İş kurallarındaki sayılar yalnızca burada durur (docs/ekip-rehberi.md, 7. bölüm).
export const DAILY_POST_LIMIT   = 2;
export const PAGE_SIZE          = 10;
export const MAX_POST_LENGTH    = 500;
export const MAX_COMMENT_LENGTH = 300;
export const MAX_BIO_LENGTH     = 160;
export const MIN_HOBBIES        = 1; // üst sınır yok: istenen kadar hobi seçilebilir
// Profil kapağı desenleri (çizimleri frontend/js/ortak/covers.js'te); ilk değer varsayılandır
export const COVERS = ['yaprak', 'kitap', 'muzik', 'spor', 'film', 'sade'];
export const SUGGESTION_LIMIT   = 5;
export const SEARCH_LIMIT       = 20;
export const LINK_TIMEOUT_MS      = 4000;   // Spotify'dan ad ve kapak en fazla bu kadar beklenir
export const MAX_LINK_TITLE_LENGTH = 200;
export const MAX_LINK_IMAGE_BYTES = 300000;
export const NOTIFICATION_LIMIT = 50;  // bildirim listesinde en fazla
export const NOTIFICATION_DAYS  = 30;  // son kaç günün bildirimleri
export const TIMEZONE_OFFSET    = '+3 hours';

// Alan sınırları (rehber 5. bölüm, "Zaman ve alan kuralları"; api-sozlesmesi.md photo_url notu)
export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 64;  // bcrypt en fazla 72 bayt okur; Türkçe harfler 2 bayt
export const MIN_NAME_LENGTH     = 2;
export const MAX_NAME_LENGTH     = 50;
export const MIN_USERNAME_LENGTH = 3;
export const MAX_USERNAME_LENGTH = 20;
export const MAX_EMAIL_LENGTH    = 254;
export const MAX_PHOTO_CHARS     = 300000;
export const MAX_POST_IMAGES     = 4;      // bir gönderide en fazla fotoğraf
export const MAX_POST_IMAGE_CHARS = 700000; // gönderi fotoğrafı: en uzun kenarı 1280 px JPEG, genelde 150–400 KB

// Oturum çerezi
export const SESSION_COOKIE = 'sakin.sid';
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 gün

// Ortam ayarları (.env). Geliştirmede varsayılanlar: demo verisi açık, herkese açık mod kapalı.
// Canlı test ortamı (.env.canli, npm run canli:kur ile oluşur): SEED_DEMO=false, PUBLIC_MODE=true, INVITE_CODE=...
export const SEED_DEMO = process.env.SEED_DEMO !== 'false';     // demo kişileri ve gönderileri kurulsun mu
export const PUBLIC_MODE = process.env.PUBLIC_MODE === 'true';  // internete açık: güvenli çerez, geliştirme dosyaları kapalı
export const INVITE_CODE = (process.env.INVITE_CODE ?? '').trim(); // boş değilse kayıt için gerekir

// Deneme sınırları (IP başına)
export const LOGIN_FAIL_LIMIT = 10;              // 15 dakikada en fazla 10 hatalı giriş
export const LOGIN_FAIL_WINDOW_MS = 15 * 60 * 1000;
export const REGISTER_LIMIT = 10;                // saatte en fazla 10 kayıt denemesi
export const REGISTER_WINDOW_MS = 60 * 60 * 1000;
