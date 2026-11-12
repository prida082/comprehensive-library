import { Router } from 'express';
import { db, now, today, localDate, daysBetween } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- dashboard ----------
router.get('/dashboard', requireRole('librarian', 'admin'), (req, res) => {
  const t = today();

  const totals = {
    books: db.prepare('SELECT COUNT(*) AS c FROM books').get().c,
    copies: db.prepare('SELECT COUNT(*) AS c FROM book_items').get().c,
    copies_available: db.prepare("SELECT COUNT(*) AS c FROM book_items WHERE status = 'available'").get().c,
    members: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'member'").get().c,
    active_loans: db.prepare("SELECT COUNT(*) AS c FROM loans WHERE status = 'active'").get().c,
    overdue_loans: db.prepare("SELECT COUNT(*) AS c FROM loans WHERE status = 'active' AND due_date < ?").get(t).c,
    digital_files: db.prepare('SELECT COUNT(*) AS c FROM ebook_files').get().c,
    active_digital_loans: db.prepare('SELECT COUNT(*) AS c FROM digital_loans WHERE active = 1 AND expires_at > ?').get(now()).c,
    waiting_reservations: db.prepare("SELECT COUNT(*) AS c FROM reservations WHERE status = 'waiting'").get().c,
  };

  // unpaid fines: returned loans not yet paid + accrued fines on active overdue loans
  const unpaidReturned = db
    .prepare("SELECT COALESCE(SUM(fine_amount), 0) AS s FROM loans WHERE status = 'returned' AND fine_paid = 0")
    .get().s;
  const overdueRows = db
    .prepare(
      `SELECT l.id, l.due_date, u.member_type, r.fine_per_day
       FROM loans l JOIN users u ON u.id = l.user_id
       LEFT JOIN borrow_rules r ON r.member_type = u.member_type
       WHERE l.status = 'active' AND l.due_date < ?`
    )
    .all(t);
  const accruedOverdue = overdueRows.reduce(
    (sum, r) => sum + daysBetween(r.due_date, t) * (r.fine_per_day ?? 5),
    0
  );
  totals.outstanding_fines = unpaidReturned + accruedOverdue;

  // circulation per day, last 14 days (bucketed by the server's local date)
  const dayCounts = {};
  const twoWeeksAgo = new Date(Date.now() - 14 * 86400000).toISOString();
  for (const row of db.prepare('SELECT borrowed_at FROM loans WHERE borrowed_at >= ?').all(twoWeeksAgo)) {
    const day = localDate(new Date(row.borrowed_at));
    dayCounts[day] = (dayCounts[day] || 0) + 1;
  }
  const circulation = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const day = localDate(d);
    circulation.push({ day, count: dayCounts[day] || 0 });
  }

  const topBooks = db
    .prepare(
      `SELECT b.id, b.title, b.author, b.cover_path, COUNT(l.id) AS borrow_count
       FROM loans l JOIN book_items i ON i.id = l.item_id JOIN books b ON b.id = i.book_id
       GROUP BY b.id ORDER BY borrow_count DESC LIMIT 8`
    )
    .all();

  const topDigital = db
    .prepare(
      `SELECT b.id AS book_id, b.title, b.author, b.cover_path, f.format, COUNT(dl.id) AS read_count
       FROM digital_loans dl JOIN ebook_files f ON f.id = dl.ebook_file_id JOIN books b ON b.id = f.book_id
       GROUP BY f.id ORDER BY read_count DESC LIMIT 8`
    )
    .all();

  const readingSeconds = db.prepare('SELECT COALESCE(SUM(seconds), 0) AS s FROM reading_sessions').get().s;

  res.json({ totals, circulation, topBooks, topDigital, reading_minutes: Math.round(readingSeconds / 60) });
});

// ---------- overdue list ----------
router.get('/overdue', requireRole('librarian', 'admin'), (req, res) => {
  const t = today();
  const rows = db
    .prepare(
      `SELECT l.*, i.barcode, b.title, b.cover_path, u.full_name, u.username, u.email, u.member_type,
         r.fine_per_day
       FROM loans l
       JOIN book_items i ON i.id = l.item_id
       JOIN books b ON b.id = i.book_id
       JOIN users u ON u.id = l.user_id
       LEFT JOIN borrow_rules r ON r.member_type = u.member_type
       WHERE l.status = 'active' AND l.due_date < ?
       ORDER BY l.due_date ASC`
    )
    .all(t);
  const items = rows.map((r) => ({
    ...r,
    overdue_days: daysBetween(r.due_date, t),
    accrued_fine: daysBetween(r.due_date, t) * (r.fine_per_day ?? 5),
  }));
  res.json({ items });
});

// ---------- members overview ----------
router.get('/members', requireRole('librarian', 'admin'), (req, res) => {
  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.email, u.role, u.member_type, u.status, u.created_at,
         (SELECT COUNT(*) FROM loans l WHERE l.user_id = u.id AND l.status = 'active') AS active_loans,
         (SELECT COALESCE(SUM(fine_amount), 0) FROM loans l WHERE l.user_id = u.id AND l.status = 'returned' AND l.fine_paid = 0) AS unpaid_fines
       FROM users u
       ORDER BY u.created_at DESC LIMIT 500`
    )
    .all();
  res.json({ items: rows });
});

// ---------- audit logs ----------
router.get('/audit', requireRole('admin'), (req, res) => {
  const limit = Math.min(500, parseInt(req.query.limit) || 100);
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?').all(limit);
  res.json({ items: rows });
});

export default router;
