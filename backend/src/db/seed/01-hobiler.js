import { demoData } from "./demo.js";

export function seed(db) {
  const insert = db.prepare("INSERT INTO hobbies (id, name, slug) VALUES (@id, @name, @slug)");
  for (const hobby of demoData().hobbies) insert.run(hobby);
}
