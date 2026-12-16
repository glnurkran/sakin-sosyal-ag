import bcrypt from "bcryptjs";
import { demoData, DEMO_PASSWORD } from "./demo.js";

// 6 demo kullanıcı (id 1–6), hobileri ve arkadaşlıkları. Şifre hepsinde: sakin1234
export function seed(db) {
  const { users, user_hobbies, friendships } = demoData();
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, username, email, password_hash, bio, photo_url, created_at, last_seen_at)
    VALUES (@id, @name, @username, @email, @password_hash, @bio, @photo_url, @created_at, @last_seen_at)
  `);
  for (const user of users) {
    insertUser.run({ ...user, password_hash: passwordHash });
  }

  const insertHobby = db.prepare("INSERT INTO user_hobbies (user_id, hobby_id) VALUES (@user_id, @hobby_id)");
  for (const row of user_hobbies) insertHobby.run(row);

  const insertFriendship = db.prepare(`
    INSERT INTO friendships (id, sender_id, receiver_id, status, created_at, updated_at)
    VALUES (@id, @sender_id, @receiver_id, @status, @created_at, @updated_at)
  `);
  for (const row of friendships) insertFriendship.run(row);
}
