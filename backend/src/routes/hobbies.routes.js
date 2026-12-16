import { Router } from "express";
import { stmt } from "../db/connection.js";
import { toHobby } from "../utils/serialize.js";

const router = Router();

const allHobbies = stmt("SELECT id, name, slug FROM hobbies ORDER BY id");

// GET /api/hobbies — oturum gerekmez (kayıt ekranı kullanır)
router.get("/", (req, res) => {
  res.json({ data: allHobbies.all().map(toHobby) });
});

export default router;
