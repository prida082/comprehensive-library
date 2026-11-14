import { Router } from 'express';
import { db, now } from '../db.js';
import { authenticate } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- my wishlist ----------
router.get('/', (req, res) => {
  const items = db
    .prepare(
      `SELECT b.*,
        (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS copies_available,
        (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies_total,
        (SELECT COUNT(*) FROM ebook_files f WHERE f.book_id = b.id) AS digital_count,
        (SELECT COALESCE(AVG(rating), 0) FROM book_reviews r WHERE r.book_id = b.id) AS avg_rating,
        f.created_at AS favorited_at
       FROM favorites f JOIN books b ON b.id = f.book_id
       WHERE f.user_id = ? ORDER BY f.created_at DESC`
    )
    .all(req.user.id);
  res.json({ items });
});

// ---------- add ----------
router.post('/:bookId', (req, res) => {
  const book = db.prepare('SELECT id FROM books WHERE id = ?').get(req.params.bookId);
  if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือเล่มนี้' });
  db.prepare('INSERT OR IGNORE INTO favorites (user_id, book_id, created_at) VALUES (?, ?, ?)').run(req.user.id, book.id, now());
  res.status(201).json({ favorited: true });
});

// ---------- remove ----------
router.delete('/:bookId', (req, res) => {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND book_id = ?').run(req.user.id, req.params.bookId);
  res.json({ favorited: false });
});

export default router;
