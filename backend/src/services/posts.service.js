// Gönderi nesnesi (api-sozlesmesi.md "Post") ve gönderi sorguları.
// Tüm gönderi adresleri ve akışlar gönderiyi buradaki tek biçimleyiciyle döndürür.
import { stmt } from "../db/connection.js";
import { PAGE_SIZE, TIMEZONE_OFFSET, DAILY_POST_LIMIT } from "../config.js";

export const REACTION_TYPES = ["onerdim", "ilham_aldim", "denemek_istiyorum"];

// Bir gönderiyi, onu görüntüleyen kişiye (@me) göre gereken her şeyle birlikte okur.
const POST_SELECT = `
  SELECT
    p.id, p.user_id, p.hobby_id, p.content, p.image_url, p.link_url, p.link_title, p.link_image, p.is_edited, p.created_at,
    u.name AS author_name, u.username AS author_username, u.photo_url AS author_photo_url,
    h.name AS hobby_name, h.slug AS hobby_slug,
    (SELECT json_group_array(url) FROM (SELECT url FROM post_images i WHERE i.post_id = p.id ORDER BY i.position)) AS images_json,
    (SELECT r.type FROM reactions r WHERE r.post_id = p.id AND r.user_id = @me) AS my_reaction,
    (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id AND r.type = 'onerdim') AS count_onerdim,
    (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id AND r.type = 'ilham_aldim') AS count_ilham_aldim,
    (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id AND r.type = 'denemek_istiyorum') AS count_denemek_istiyorum,
    EXISTS (
      SELECT 1 FROM friendships f
      WHERE f.status = 'kabul'
        AND ((f.sender_id = p.user_id AND f.receiver_id = @me) OR (f.sender_id = @me AND f.receiver_id = p.user_id))
    ) AS is_friend,
    EXISTS (SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = @me) AS is_saved,
    EXISTS (
      SELECT 1 FROM comments c
      WHERE c.post_id = p.id AND c.user_id <> p.user_id
        AND (u.last_seen_at IS NULL OR c.created_at > u.last_seen_at)
    ) AS has_new_comment
  FROM posts p
  JOIN users u ON u.id = p.user_id
  JOIN hobbies h ON h.id = p.hobby_id
`;
const ORDER_PAGE = "ORDER BY p.created_at DESC, p.id DESC LIMIT @limit OFFSET @offset";

const postByIdStmt = stmt(`${POST_SELECT} WHERE p.id = @id`);
const friendsFeedStmt = stmt(`
  ${POST_SELECT}
  WHERE p.user_id IN (
    SELECT CASE WHEN f.sender_id = @me THEN f.receiver_id ELSE f.sender_id END
    FROM friendships f
    WHERE f.status = 'kabul' AND (f.sender_id = @me OR f.receiver_id = @me)
  )
  ${ORDER_PAGE}
`);
const hobbyFeedStmt = stmt(`${POST_SELECT} WHERE p.hobby_id = @hobby_id ${ORDER_PAGE}`);
const userPostsStmt = stmt(`${POST_SELECT} WHERE p.user_id = @user_id ${ORDER_PAGE}`);
// Kaydedilenler kaydetme zamanına göre, son kaydedilen en üstte
const savedPostsStmt = stmt(`
  ${POST_SELECT}
  JOIN saved_posts saved ON saved.post_id = p.id AND saved.user_id = @me
  ORDER BY saved.created_at DESC, p.id DESC
  LIMIT @limit OFFSET @offset
`);
// "Denemek istiyorum" dediklerim, tepki zamanına göre; son eklenen en üstte
const toTryPostsStmt = stmt(`
  ${POST_SELECT}
  JOIN reactions mine ON mine.post_id = p.id AND mine.user_id = @me AND mine.type = 'denemek_istiyorum'
  ORDER BY mine.created_at DESC, mine.id DESC
  LIMIT @limit OFFSET @offset
`);

const usedTodayStmt = stmt(`
  SELECT COUNT(*) AS used FROM posts
  WHERE user_id = @me AND date(created_at, @tz) = date('now', @tz)
`);

/** Post nesnesi. Tepki sayıları ve "yeni yorum" bilgisi yalnızca gönderinin sahibine döner. */
export function toPost(row, meId) {
  const isMine = row.user_id === meId;
  return {
    id: row.id,
    author: {
      id: row.user_id,
      name: row.author_name,
      username: row.author_username,
      photo_url: row.author_photo_url ?? null,
    },
    hobby: { id: row.hobby_id, name: row.hobby_name, slug: row.hobby_slug },
    content: row.content,
    images: JSON.parse(row.images_json ?? "[]"),
    image_url: JSON.parse(row.images_json ?? "[]")[0] ?? null, // eski istemciler için ilk fotoğraf
    link: row.link_url ? { url: row.link_url, title: row.link_title, image_url: row.link_image ?? null } : null,
    created_at: row.created_at,
    is_edited: Boolean(row.is_edited),
    is_mine: isMine,
    my_reaction: row.my_reaction ?? null,
    reaction_counts: isMine
      ? {
        onerdim: row.count_onerdim,
        ilham_aldim: row.count_ilham_aldim,
        denemek_istiyorum: row.count_denemek_istiyorum,
      }
      : null,
    can_comment: isMine || Boolean(row.is_friend),
    has_new_comments: isMine ? Boolean(row.has_new_comment) : false,
    is_saved: Boolean(row.is_saved),
  };
}

/** Görüntüleyene göre biçimlenmiş tek gönderi ya da null. */
export function getPost(postId, meId) {
  const row = postByIdStmt.get({ id: postId, me: meId });
  return row ? toPost(row, meId) : null;
}

/** "?page=2" → 2; geçersizse 1. */
export function parsePage(value) {
  const page = Number.parseInt(String(value ?? "1"), 10);
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

// Bir fazlası istenir: gelirse bir sonraki sayfa vardır.
function paginate(statement, params, page, meId) {
  const rows = statement.all({ ...params, me: meId, limit: PAGE_SIZE + 1, offset: (page - 1) * PAGE_SIZE });
  return {
    items: rows.slice(0, PAGE_SIZE).map((row) => toPost(row, meId)),
    page,
    has_more: rows.length > PAGE_SIZE,
  };
}

export const friendsFeed = (meId, page) => paginate(friendsFeedStmt, {}, page, meId);
export const hobbyFeed = (hobbyId, meId, page) => paginate(hobbyFeedStmt, { hobby_id: hobbyId }, page, meId);
export const userPosts = (userId, meId, page) => paginate(userPostsStmt, { user_id: userId }, page, meId);
export const savedPosts = (meId, page) => paginate(savedPostsStmt, {}, page, meId);
export const toTryPosts = (meId, page) => paginate(toTryPostsStmt, {}, page, meId);

/** Günlük hak: Türkiye saatine göre bugün paylaşılan gönderiler (silinen gönderi hakkı geri verir). */
export function quotaFor(meId) {
  const { used } = usedTodayStmt.get({ me: meId, tz: TIMEZONE_OFFSET });
  return { limit: DAILY_POST_LIMIT, used, left: Math.max(0, DAILY_POST_LIMIT - used) };
}
