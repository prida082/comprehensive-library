import { Router } from 'express';
import { db, now, audit } from '../db.js';
import { authenticate } from '../auth.js';

const router = Router();
router.use(authenticate);

const year = new Date().getFullYear();

// ---------- my challenge + badges ----------
router.get('/me', (req, res) => {
  const row = db.prepare('SELECT target FROM user_challenges WHERE user_id = ? AND year = ?').get(req.user.id, year);

  // books read this year = distinct books from physical loans + digital loans borrowed
  // this year (calendar year on the SERVER's local timezone, not UTC)
  const booksRead = db
    .prepare(
      `SELECT COUNT(*) AS c FROM (
         SELECT i.book_id FROM loans l JOIN book_items i ON i.id = l.item_id
         WHERE l.user_id = ? AND strftime('%Y', l.borrowed_at, 'localtime') = ?
         UNION
         SELECT f.book_id FROM digital_loans dl JOIN ebook_files f ON f.id = dl.ebook_file_id
         WHERE dl.user_id = ? AND strftime('%Y', dl.borrowed_at, 'localtime') = ?
       )`
    )
    .get(req.user.id, String(year), req.user.id, String(year)).c;

  // stats for badge computation
  const totalPhysical = db.prepare("SELECT COUNT(*) AS c FROM loans WHERE user_id = ?").get(req.user.id).c;
  const totalDigital = db.prepare("SELECT COUNT(*) AS c FROM digital_loans WHERE user_id = ?").get(req.user.id).c;
  const totalReviews = db.prepare('SELECT COUNT(*) AS c FROM book_reviews WHERE user_id = ?').get(req.user.id).c;
  const totalFavorites = db.prepare('SELECT COUNT(*) AS c FROM favorites WHERE user_id = ?').get(req.user.id).c;

  const target = row?.target ?? null;
  const badges = [];
  if (totalPhysical >= 1) badges.push('first_loan');
  if (totalPhysical >= 10) badges.push('loans_10');
  if (totalPhysical >= 50) badges.push('loans_50');
  if (totalDigital >= 1) badges.push('digital_first');
  if (totalDigital >= 10) badges.push('digital_10');
  if (totalReviews >= 1) badges.push('reviewer');
  if (totalReviews >= 10) badges.push('reviewer_10');
  if (totalFavorites >= 5) badges.push('wishlist_5');
  if (target && booksRead >= target) badges.push('challenge_done');

  res.json({
    year,
    target,
    books_read: booksRead,
    badges,
    joined: !!row,
    stats: { totalPhysical, totalDigital, totalReviews, totalFavorites },
  });
});

// ---------- join / set target ----------
router.put('/me', (req, res) => {
  const target = parseInt(req.body?.target);
  if (!target || target < 1 || target > 365) return res.status(400).json({ error: 'เป้าหมายต้องเป็นตัวเลข 1-365' });
  db.prepare(
    `INSERT INTO user_challenges (user_id, year, target, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET year = excluded.year, target = excluded.target, updated_at = excluded.updated_at`
  ).run(req.user.id, year, target, now());
  audit(req.user, 'challenge.set', 'user', req.user.id, `year=${year} target=${target}`);
  res.json({ year, target, joined: true });
});

export default router;
