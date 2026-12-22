import { test } from "node:test";
import assert from "node:assert/strict";
import Database from "better-sqlite3";
import { migrateDatabase } from "../../src/db/setup.js";

// Eski şemayla kurulmuş (gerçek veri içeren) bir veritabanı güncellenince veri kaybolmamalı.
test("eski veritabanı güncellenir, var olan satırlar korunur, ikinci çalıştırma bir şey yapmaz", () => {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
    );
    CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);
    CREATE TABLE posts (id INTEGER PRIMARY KEY AUTOINCREMENT, content TEXT NOT NULL, image_url TEXT);
    INSERT INTO posts (content, image_url) VALUES ('Eski gönderi', NULL), ('Fotoğraflı', '/uploads/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg');
    INSERT INTO users (name) VALUES ('Eski kullanıcı');
    INSERT INTO comments (post_id, user_id, content) VALUES (1, 2, 'Eski yorum');
  `);

  const applied = migrateDatabase(db);
  assert.ok(applied.includes("comments.updated_at"));
  const columns = db.prepare("PRAGMA table_info(comments)").all().map((c) => c.name);
  assert.ok(columns.includes("updated_at"));
  assert.equal(db.prepare("SELECT content FROM comments").get().content, "Eski yorum");

  assert.deepEqual(db.prepare("SELECT name, cover FROM users").get(), { name: "Eski kullanıcı", cover: "yaprak" });
  assert.deepEqual(db.prepare("SELECT content, link_url, link_title, link_image FROM posts WHERE id = 1").get(),
    { content: "Eski gönderi", link_url: null, link_title: null, link_image: null });
  assert.ok(applied.includes("post_images"));
  assert.deepEqual(db.prepare("SELECT post_id, position, url FROM post_images").all(),
    [{ post_id: 2, position: 0, url: "/uploads/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg" }]);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM posts WHERE image_url IS NOT NULL").get().c, 0);
  assert.ok(applied.includes("saved_posts"));
  assert.deepEqual(migrateDatabase(db), []);
  db.close();
});
