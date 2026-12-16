import { demoData } from "./demo.js";

// Spor (3) ve Film/Dizi (4) hobilerindeki demo gönderileri; ardından tüm demo tepkileri ve yorumları
// (03 dosyası daha önce çalıştığı için bütün gönderiler artık veritabanında).
const HOBBY_IDS = [3, 4];

export function seed(db) {
  const { posts, reactions, comments } = demoData();

  const insertPost = db.prepare(`
    INSERT INTO posts (id, user_id, hobby_id, content, image_url, is_edited, created_at, updated_at)
    VALUES (@id, @user_id, @hobby_id, @content, @image_url, @is_edited, @created_at, @updated_at)
  `);
  for (const post of posts.filter((p) => HOBBY_IDS.includes(p.hobby_id))) {
    insertPost.run({ ...post, is_edited: post.is_edited ? 1 : 0 });
  }

  const insertReaction = db.prepare(`
    INSERT INTO reactions (id, post_id, user_id, type, created_at)
    VALUES (@id, @post_id, @user_id, @type, @created_at)
  `);
  for (const reaction of reactions) insertReaction.run(reaction);

  const insertComment = db.prepare(`
    INSERT INTO comments (id, post_id, user_id, content, created_at)
    VALUES (@id, @post_id, @user_id, @content, @created_at)
  `);
  for (const comment of comments) insertComment.run(comment);
}
