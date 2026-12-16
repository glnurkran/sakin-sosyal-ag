import { demoData } from "./demo.js";

// Kitap (1) ve Müzik (2) hobilerindeki demo gönderileri. Kimlikler ön yüzdeki demo verisiyle aynıdır.
const HOBBY_IDS = [1, 2];

export function seed(db) {
  const insert = db.prepare(`
    INSERT INTO posts (id, user_id, hobby_id, content, image_url, is_edited, created_at, updated_at)
    VALUES (@id, @user_id, @hobby_id, @content, @image_url, @is_edited, @created_at, @updated_at)
  `);
  for (const post of demoData().posts.filter((p) => HOBBY_IDS.includes(p.hobby_id))) {
    insert.run({ ...post, is_edited: post.is_edited ? 1 : 0 });
  }
}
