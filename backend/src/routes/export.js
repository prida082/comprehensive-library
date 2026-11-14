import { Router } from 'express';
import { db, today, daysBetween } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);
router.use(requireRole('librarian', 'admin'));

// RFC 4180 CSV — \ufeff BOM so Excel opens Thai text correctly
function csv(res, filename, headers, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const body = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}-${today()}.csv"`);
  res.send('\ufeff' + body);
}

// GET /api/export/:what  → books | members | loans | overdue
router.get('/:what', (req, res) => {
  const what = String(req.params.what).toLowerCase();

  if (what === 'books') {
    const rows = db
      .prepare(
        `SELECT b.id, b.title, b.author, b.isbn, b.publisher, b.pub_year, b.ddc, b.category, b.language,
           (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies,
           (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS available,
           (SELECT COALESCE(AVG(rating), 0) FROM book_reviews r WHERE r.book_id = b.id) AS avg_rating
         FROM books b ORDER BY b.id`
      )
      .all();
    return csv(res, 'books',
      ['id', 'title', 'author', 'isbn', 'publisher', 'pub_year', 'ddc', 'category', 'language', 'copies', 'available', 'avg_rating'],
      rows.map((r) => [r.id, r.title, r.author, r.isbn, r.publisher, r.pub_year, r.ddc, r.category, r.language, r.copies, r.available, r.avg_rating ? r.avg_rating.toFixed(1) : ''])
    );
  }

  if (what === 'members') {
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.full_name, u.email, u.role, u.member_type, u.status, u.created_at,
           (SELECT COUNT(*) FROM loans l WHERE l.user_id = u.id) AS total_loans,
           (SELECT COUNT(*) FROM loans l WHERE l.user_id = u.id AND l.status = 'active') AS active_loans
         FROM users u ORDER BY u.id`
      )
      .all();
    return csv(res, 'members',
      ['id', 'username', 'full_name', 'email', 'role', 'member_type', 'status', 'registered_at', 'total_loans', 'active_loans'],
      rows.map((r) => [r.id, r.username, r.full_name, r.email, r.role, r.member_type, r.status, r.created_at, r.total_loans, r.active_loans])
    );
  }

  if (what === 'loans') {
    const rows = db
      .prepare(
        `SELECT l.id, u.username, u.full_name, b.title, i.barcode, l.borrowed_at, l.due_date, l.returned_at,
           l.renew_count, l.status, l.fine_amount, l.fine_paid
         FROM loans l
         JOIN users u ON u.id = l.user_id
         JOIN book_items i ON i.id = l.item_id
         JOIN books b ON b.id = i.book_id
         ORDER BY l.id DESC LIMIT 10000`
      )
      .all();
    return csv(res, 'loans',
      ['id', 'username', 'member', 'book', 'barcode', 'borrowed_at', 'due_date', 'returned_at', 'renews', 'status', 'fine_amount', 'fine_paid'],
      rows.map((r) => [r.id, r.username, r.full_name, r.title, r.barcode, r.borrowed_at, r.due_date, r.returned_at, r.renew_count, r.status, r.fine_amount, r.fine_paid ? 'yes' : ''])
    );
  }

  if (what === 'overdue') {
    const t = today();
    const rows = db
      .prepare(
        `SELECT l.id, u.username, u.full_name, u.email, b.title, i.barcode, l.due_date, r.fine_per_day
         FROM loans l
         JOIN users u ON u.id = l.user_id
         JOIN book_items i ON i.id = l.item_id
         JOIN books b ON b.id = i.book_id
         LEFT JOIN borrow_rules r ON r.member_type = u.member_type
         WHERE l.status = 'active' AND l.due_date < ?
         ORDER BY l.due_date`
      )
      .all(t);
    return csv(res, 'overdue',
      ['id', 'username', 'member', 'email', 'book', 'barcode', 'due_date', 'days_overdue', 'accrued_fine'],
      rows.map((r) => [r.id, r.username, r.full_name, r.email, r.title, r.barcode, r.due_date, daysBetween(r.due_date, t), daysBetween(r.due_date, t) * (r.fine_per_day ?? 5)])
    );
  }

  res.status(404).json({ error: 'ไม่รู้จักรายงานนี้ (books | members | loans | overdue)' });
});

export default router;
