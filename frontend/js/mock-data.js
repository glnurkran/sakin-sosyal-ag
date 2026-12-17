/*
  Sakin Sosyal Ağ — sahte (demo) veri
  Arka yüz hazır olana kadar ön yüz bu veriyle çalışır. Alan adları
  docs/api-sozlesmesi.md ve docs/ekip-rehberi.md 5. bölümdeki şemayla aynıdır.

  Zamanlar sabit tarih yerine "şu andan kaç saat önce" olarak verilir;
  böylece demo her gün açıldığında gönderiler güncel görünür.

  Kim kimdir (önerilen demo hesabı: deniz@ornek.com, şifre: sakin1234)
  1 Deniz  Kitap, Müzik, Film/Dizi   ana demo kullanıcısı
  2 Ayşe   Kitap, Film/Dizi          Deniz'in arkadaşı
  3 Mert   Müzik, Spor               Deniz'in arkadaşı
  4 Can    Spor, Film/Dizi           Deniz'e istek göndermiş (bekliyor)
  5 Zeynep Kitap, Müzik              Deniz ona istek göndermiş (bekliyor)
  6 Elif   Kitap, Spor               bağlantı yok
*/

export const DEMO_PASSWORD = "sakin1234";

export const HOBBIES = [
  { id: 1, name: "Kitap", slug: "kitap" },
  { id: 2, name: "Müzik", slug: "muzik" },
  { id: 3, name: "Spor", slug: "spor" },
  { id: 4, name: "Film/Dizi", slug: "film-dizi" },
];

const USERS = [
  { id: 1, name: "Deniz Arslan", username: "deniz", email: "deniz@ornek.com", bio: "Akşamları kitap, hafta sonları uzun film.", hobby_ids: [1, 2, 4], created_h: 720 },
  { id: 2, name: "Ayşe Yılmaz", username: "ayse", email: "ayse@ornek.com", bio: "Öykü okurum, eski filmleri severim.", hobby_ids: [1, 4], created_h: 700 },
  { id: 3, name: "Mert Demir", username: "mert", email: "mert@ornek.com", bio: "Plak, koşu ve sabah kahvesi.", hobby_ids: [2, 3], created_h: 650 },
  { id: 4, name: "Can Tekin", username: "can", email: "can@ornek.com", bio: "Basketbol ve bilim kurgu dizileri.", hobby_ids: [3, 4], created_h: 500 },
  { id: 5, name: "Zeynep Aksoy", username: "zeynep", email: "zeynep@ornek.com", bio: "Şiir ve caz.", hobby_ids: [1, 2], created_h: 400 },
  { id: 6, name: "Elif Kaya", username: "elif", email: "elif@ornek.com", bio: "Yüzme ve polisiye romanlar.", hobby_ids: [1, 3], created_h: 300 },
];

// sender_id → receiver_id
const FRIENDSHIPS = [
  { id: 1, sender_id: 2, receiver_id: 1, status: "kabul", created_h: 600 },
  { id: 2, sender_id: 1, receiver_id: 3, status: "kabul", created_h: 580 },
  { id: 3, sender_id: 2, receiver_id: 3, status: "kabul", created_h: 560 },
  { id: 4, sender_id: 4, receiver_id: 1, status: "bekliyor", created_h: 20 },
  { id: 5, sender_id: 1, receiver_id: 5, status: "bekliyor", created_h: 30 },
];

// h: kaç saat önce paylaşıldı; edited_h: varsa kaç saat önce düzenlendi
const POSTS = [
  // Deniz (1) — biri bugün paylaşıldığı için günlük hakkı 1/2
  { id: 1, user_id: 1, hobby_id: 1, h: 1, today: true, content: "Tutunamayanlar'a yeniden başladım. Bu sefer acele etmeden, günde birkaç sayfa." },
  { id: 2, user_id: 1, hobby_id: 2, h: 30, edited_h: 28, content: "Akşam yürüyüşünde Erkin Koray dinledim. Uzun zamandır bir albümü baştan sona bu kadar dikkatle dinlememiştim." },

  // Ayşe (2) — Kitap, Film/Dizi
  { id: 3, user_id: 2, hobby_id: 1, h: 2, content: "Bu hafta Sait Faik'in öykülerini yeniden okudum. Kısa ama insanın içinde uzun süre kalan cümleler. Çay eşliğinde, acele etmeden." },
  { id: 4, user_id: 2, hobby_id: 4, h: 6, content: "Pazar akşamı Yeşilçam'dan Selvi Boylum Al Yazmalım'ı izledim. Kaçıncı kez bilmiyorum, yine aynı sahnede durdum." },
  { id: 5, user_id: 2, hobby_id: 1, h: 26, content: "Kitap kulübümüzde bu ay Sabahattin Ali okuyoruz. İçimizdeki Şeytan'ı bitirdim, konuşacak çok şey var." },
  { id: 6, user_id: 2, hobby_id: 4, h: 50, content: "Kısa bir dizi önerisi: altı bölüm, her biri bir öykü. Hafta içi akşamlarına tam uyuyor." },
  { id: 7, user_id: 2, hobby_id: 1, h: 98, content: "Kitapçıda rastgele bir raftan bir kitap aldım, kapağına bakmadan. Şimdilik iyi gidiyor." },
  { id: 8, user_id: 2, hobby_id: 4, h: 150, content: "Sinemada altyazılı bir belgesel izledim. Salonda yedi kişiydik, çok sessiz ve güzeldi." },

  // Mert (3) — Müzik, Spor
  { id: 9, user_id: 3, hobby_id: 3, h: 3, content: "Sabah 5 km koştum. Hız değil, nefes üzerine çalışıyorum bu ay." },
  { id: 10, user_id: 3, hobby_id: 2, h: 8, content: "Bit pazarından eski bir Zeki Müren plağı buldum. Cızırtısıyla birlikte ayrı güzel." },
  { id: 11, user_id: 3, hobby_id: 3, h: 32, content: "Mahalledeki parkta pazar sabahları basketbol oynuyoruz, isteyen gelsin." },
  { id: 12, user_id: 3, hobby_id: 2, h: 56, content: "Bu hafta sadece enstrümantal müzik dinleyerek çalıştım. Odaklanmama gerçekten yardım etti." },
  { id: 13, user_id: 3, hobby_id: 2, h: 110, content: "Bağlama dersine başladım. İlk hafta parmaklarım acıdı ama çok keyifli." },
  { id: 14, user_id: 3, hobby_id: 3, h: 170, content: "Uzun bir aradan sonra yüzmeye döndüm. 20 dakika bile yeterince iyi hissettirdi." },

  // Can (4) — Spor, Film/Dizi
  { id: 15, user_id: 4, hobby_id: 4, h: 5, content: "Bilim kurgu seven varsa: eski bir diziyi baştan izliyorum, efektler eski ama hikâye hâlâ çok iyi." },
  { id: 16, user_id: 4, hobby_id: 3, h: 40, content: "Haftada üç gün yürüyüş hedefim tuttu. Küçük ama düzenli." },
  { id: 17, user_id: 4, hobby_id: 4, h: 90, content: "Bir yönetmenin bütün filmlerini sırayla izlemeye karar verdim. İlk üçü bitti." },
  { id: 18, user_id: 4, hobby_id: 3, h: 130, content: "Masa tenisi turnuvasında ilk turda elendim ama çok güldük." },

  // Zeynep (5) — Kitap, Müzik
  { id: 19, user_id: 5, hobby_id: 2, h: 4, content: "Yağmurlu bir akşam ve eski bir caz albümü. Başka bir şeye gerek yok." },
  { id: 20, user_id: 5, hobby_id: 1, h: 20, content: "Cemal Süreya'dan birkaç şiir okudum, birini ezberledim." },
  { id: 21, user_id: 5, hobby_id: 1, h: 75, content: "Kütüphanede sessiz bir köşe buldum. Telefonu çantada bırakınca iki saat nasıl geçti anlamadım." },
  { id: 22, user_id: 5, hobby_id: 2, h: 140, content: "Piyano için kolay bir parça öğreniyorum, yavaş yavaş." },

  // Elif (6) — Kitap, Spor
  { id: 23, user_id: 6, hobby_id: 1, h: 10, content: "Bir polisiye bitirdim, katili son sayfaya kadar tahmin edemedim." },
  { id: 24, user_id: 6, hobby_id: 3, h: 36, content: "Havuzda 1000 metreyi ilk kez durmadan yüzdüm." },
  { id: 25, user_id: 6, hobby_id: 1, h: 80, content: "Kitap ayracı koleksiyonum büyüyor, en sevdiğim bir müze hediyesi." },
  { id: 26, user_id: 6, hobby_id: 3, h: 160, content: "Sabah yogasına başladım, 15 dakika bile günü değiştiriyor." },
];

const REACTIONS = [
  // Deniz'in gönderilerine gelen tepkiler (sayıları yalnızca Deniz görür)
  { post_id: 2, user_id: 2, type: "onerdim" },
  { post_id: 2, user_id: 3, type: "onerdim" },
  { post_id: 2, user_id: 5, type: "ilham_aldim" },
  { post_id: 2, user_id: 6, type: "onerdim" },
  { post_id: 1, user_id: 2, type: "denemek_istiyorum" },
  // Deniz'in verdiği tepkiler
  { post_id: 3, user_id: 1, type: "ilham_aldim" },
  { post_id: 10, user_id: 1, type: "denemek_istiyorum" },
  // Diğerleri
  { post_id: 3, user_id: 5, type: "onerdim" },
  { post_id: 9, user_id: 4, type: "ilham_aldim" },
  { post_id: 19, user_id: 3, type: "ilham_aldim" },
];

const COMMENTS = [
  { post_id: 2, user_id: 2, h: 27, content: "Hangi albüm? Ben de dinlemek isterim." },
  { post_id: 2, user_id: 1, h: 26, content: "Elektronik Türküler. Mutlaka dene." },
  { post_id: 3, user_id: 3, h: 1, content: "Ben de bayılırım, özellikle Haritada Bir Nokta." },
  { post_id: 1, user_id: 3, h: 0.5, content: "Kolay gelsin, uzun yolculuk :)" },
];

const hoursAgo = (now, h) => new Date(now - h * 3600 * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");

// Türkiye saatine göre bugünün başlangıcı (00:00, UTC+3)
function turkeyDayStart(now) {
  const offset = 3 * 3600 * 1000;
  const shifted = new Date(now + offset);
  shifted.setUTCHours(0, 0, 0, 0);
  return shifted.getTime() - offset;
}

// "today: true" olan gönderi, demo hangi saatte açılırsa açılsın bugünün içinde kalır
function postTime(now, h, today) {
  const time = now - h * 3600 * 1000;
  const earliest = turkeyDayStart(now) + 60 * 1000;
  return today && time < earliest ? hoursAgo(now, (now - Math.min(earliest, now)) / 3600000) : hoursAgo(now, h);
}

/** Demo verisini, verilen "şimdi" zamanına göre tarihleyerek üretir. */
export function createSeedData(now = Date.now()) {
  return {
    users: USERS.map(({ hobby_ids, created_h, ...u }) => ({
      ...u,
      password: DEMO_PASSWORD, // sahte sunucu bunu ilk yüklemede SHA-256 özetine çevirir, düz şifre saklanmaz
      photo_url: null,
      created_at: hoursAgo(now, created_h),
      last_seen_at: hoursAgo(now, 24),
    })),
    hobbies: HOBBIES.map((h) => ({ ...h })),
    user_hobbies: USERS.flatMap((u) => u.hobby_ids.map((hobby_id) => ({ user_id: u.id, hobby_id }))),
    friendships: FRIENDSHIPS.map(({ created_h, ...f }) => ({
      ...f,
      created_at: hoursAgo(now, created_h),
      updated_at: f.status === "bekliyor" ? null : hoursAgo(now, created_h - 1),
    })),
    posts: POSTS.map(({ h, edited_h, today, ...p }) => ({
      ...p,
      image_url: null,
      is_edited: edited_h !== undefined,
      created_at: postTime(now, h, today),
      updated_at: edited_h !== undefined ? hoursAgo(now, edited_h) : null,
    })),
    reactions: REACTIONS.map((r, i) => ({ id: i + 1, ...r, created_at: hoursAgo(now, 1) })),
    comments: COMMENTS.map(({ h, ...c }, i) => ({ id: i + 1, ...c, created_at: hoursAgo(now, h) })),
    reports: [],
    saved_posts: [],
    comment_likes: [],
  };
}
