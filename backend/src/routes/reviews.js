import { Router } from 'express';
import { db, now, audit } from '../db.js';
import { authenticate } from '../auth.js';

// Mounted at /api — routes carry the full /books/:bookId/reviews path so
// req.params.bookId is a normal route param.
const router = Router();
router.use(authenticate);

const reviewSelect = `
  SELECT r.id, r.book_id, r.user_id, r.rating, r.comment, r.created_at, r.updated_at,
    u.username, u.full_name, u.avatar_path
  FROM book_reviews r JOIN users u ON u.id = r.user_id
`;

function bookOr404(req, res) {
  const book = db.prepare('SELECT id, title FROM books WHERE id = ?').get(req.params.bookId);
  if (!book) {
    res.status(404).json({ error: 'ไม่พบหนังสือเล่มนี้' });
    return null;
  }
  return book;
}

/** has the user borrowed this book (physical or digital)? — required to post a review */
function hasBorrowed(userId, bookId) {
  const physical = db
    .prepare(
      `SELECT l.id FROM loans l JOIN book_items i ON i.id = l.item_id
       WHERE l.user_id = ? AND i.book_id = ? LIMIT 1`
    )
    .get(userId, bookId);
  if (physical) return true;
  const digital = db
    .prepare(
      `SELECT dl.id FROM digital_loans dl JOIN ebook_files f ON f.id = dl.ebook_file_id
       WHERE dl.user_id = ? AND f.book_id = ? LIMIT 1`
    )
    .get(userId, bookId);
  return !!digital;
}

// ---------- list ----------
router.get('/books/:bookId/reviews', (req, res) => {
  const book = bookOr404(req, res);
  if (!book) return;

  const items = db.prepare(`${reviewSelect} WHERE r.book_id = ? ORDER BY r.updated_at DESC LIMIT 100`).all(book.id);
  const agg = db
    .prepare('SELECT COALESCE(AVG(rating), 0) AS avg, COUNT(*) AS count FROM book_reviews WHERE book_id = ?')
    .get(book.id);
  const mine = db.prepare('SELECT id, rating, comment, updated_at FROM book_reviews WHERE book_id = ? AND user_id = ?').get(book.id, req.user.id);

  res.json({
    items,
    avg: Math.round(agg.avg * 10) / 10,
    count: agg.count,
    mine: mine || null,
    can_review: hasBorrowed(req.user.id, book.id),
  });
});

// ---------- create / update own review ----------
router.post('/books/:bookId/reviews', (req, res) => {
  const book = bookOr404(req, res);
  if (!book) return;

  const rating = parseInt(req.body?.rating);
  if (!rating || rating < 1 || rating > 5) return res.status(400).json({ error: 'คะแนนต้องเป็น 1-5' });
  if (!hasBorrowed(req.user.id, book.id)) {
    return res.status(403).json({ error: 'ต้องยืมหนังสือเล่มนี้ (เล่มจริงหรือดิจิทัล) ก่อนจึงจะรีวิวได้' });
  }

  const comment = req.body?.comment ? String(req.body.comment).trim().slice(0, 2000) : null;
  const existing = db.prepare('SELECT id FROM book_reviews WHERE book_id = ? AND user_id = ?').get(book.id, req.user.id);

  if (existing) {
    db.prepare('UPDATE book_reviews SET rating = ?, comment = ?, updated_at = ? WHERE id = ?').run(rating, comment, now(), existing.id);
    audit(req.user, 'review.update', 'book', book.id, `rating=${rating}`);
  } else {
    db.prepare('INSERT INTO book_reviews (book_id, user_id, rating, comment, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(book.id, req.user.id, rating, comment, now(), now());
    audit(req.user, 'review.create', 'book', book.id, `rating=${rating}`);
  }

  const row = db.prepare(`${reviewSelect} WHERE r.book_id = ? AND r.user_id = ?`).get(book.id, req.user.id);
  const agg = db
    .prepare('SELECT COALESCE(AVG(rating), 0) AS avg, COUNT(*) AS count FROM book_reviews WHERE book_id = ?')
    .get(book.id);
  res.status(existing ? 200 : 201).json({ review: row, avg: Math.round(agg.avg * 10) / 10, count: agg.count });
});

// ---------- delete own review (staff may delete any) ----------
router.delete('/books/:bookId/reviews/:reviewId', (req, res) => {
  const review = db.prepare('SELECT * FROM book_reviews WHERE id = ? AND book_id = ?').get(req.params.reviewId, req.params.bookId);
  if (!review) return res.status(404).json({ error: 'ไม่พบรีวิวนี้' });
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  if (review.user_id !== req.user.id && !isStaff) return res.status(403).json({ error: 'ไม่มีสิทธิ์ลบรีวิวของผู้อื่น' });

  db.prepare('DELETE FROM book_reviews WHERE id = ?').run(review.id);
  audit(req.user, 'review.delete', 'book', review.book_id, '');
  res.json({ ok: true });
});

export default router;
