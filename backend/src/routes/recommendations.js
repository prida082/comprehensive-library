import { Router } from 'express';
import { db } from '../db.js';
import { authenticate } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- personalized recommendations ----------
// Score = borrow popularity + avg rating, within categories (or authors) the member has
// borrowed from before; falls back to global most-borrowed for new members.
router.get('/', (req, res) => {
  const uid = req.user.id;

  const favCats = db
    .prepare(
      `SELECT b.category, COUNT(*) AS n FROM loans l
       JOIN book_items i ON i.id = l.item_id JOIN books b ON b.id = i.book_id
       WHERE l.user_id = ? AND b.category IS NOT NULL
       GROUP BY b.category ORDER BY n DESC LIMIT 3`
    )
    .all(uid);
  const favAuthors = db
    .prepare(
      `SELECT b.author, COUNT(*) AS n FROM loans l
       JOIN book_items i ON i.id = l.item_id JOIN books b ON b.id = i.book_id
       WHERE l.user_id = ? GROUP BY b.author ORDER BY n DESC LIMIT 3`
    )
    .all(uid);

  const borrowedBooks = db
    .prepare(
      `SELECT DISTINCT book_id FROM (
         SELECT i.book_id FROM loans l JOIN book_items i ON i.id = l.item_id WHERE l.user_id = ?
         UNION
         SELECT f.book_id FROM digital_loans dl JOIN ebook_files f ON f.id = dl.ebook_file_id WHERE dl.user_id = ?
       )`
    )
    .all(uid, uid)
    .map((r) => r.book_id);
  const exclude = borrowedBooks.length ? `AND b.id NOT IN (${borrowedBooks.map(() => '?').join(',')})` : '';

  const baseSelect = `
    SELECT b.*,
      (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS copies_available,
      (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies_total,
      (SELECT COUNT(*) FROM ebook_files f WHERE f.book_id = b.id) AS digital_count,
      (SELECT COALESCE(AVG(rating), 0) FROM book_reviews r WHERE r.book_id = b.id) AS avg_rating,
      (SELECT COUNT(*) FROM book_reviews r WHERE r.book_id = b.id) AS review_count,
      (SELECT COUNT(*) FROM loans l JOIN book_items i ON i.id = l.item_id WHERE i.book_id = b.id) AS borrow_count
    FROM books b
    WHERE 1=1 ${exclude}
  `;

  let items = [];
  const catParams = favCats.map((c) => c.category);
  if (catParams.length) {
    items = db
      .prepare(`${baseSelect} AND b.category IN (${catParams.map(() => '?').join(',')}) ORDER BY borrow_count DESC, avg_rating DESC LIMIT 8`)
      .all(...borrowedBooks, ...catParams);
  }
  if (items.length < 4 && favAuthors.length) {
    const seen = new Set(items.map((b) => b.id));
    const authorParams = favAuthors.map((a) => a.author);
    const more = db
      .prepare(`${baseSelect} AND b.author IN (${authorParams.map(() => '?').join(',')}) ORDER BY borrow_count DESC, avg_rating DESC LIMIT 8`)
      .all(...borrowedBooks, ...authorParams);
    items.push(...more.filter((b) => !seen.has(b.id)));
  }
  if (items.length < 4) {
    const seen = new Set(items.map((b) => b.id));
    const more = db
      .prepare(`${baseSelect} ORDER BY borrow_count DESC, avg_rating DESC LIMIT 12`)
      .all(...borrowedBooks);
    items.push(...more.filter((b) => !seen.has(b.id)));
  }

  res.json({ items: items.slice(0, 8), based_on: { categories: catParams, authors: favAuthors.map((a) => a.author) } });
});

export default router;
