import { Router } from 'express';
import { db, now, audit } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- helpers ----------
const bookListSelect = `
  SELECT b.*,
    (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies_total,
    (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS copies_available,
    (SELECT COUNT(*) FROM ebook_files f WHERE f.book_id = b.id) AS digital_count,
    (SELECT COUNT(*) FROM reservations r WHERE r.book_id = b.id AND r.status IN ('waiting','ready')) AS reservations_active
  FROM books b
`;

function getBookOr404(id, res) {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(id);
  if (!book) {
    res.status(404).json({ error: 'ไม่พบหนังสือเล่มนี้' });
    return null;
  }
  return book;
}

// ---------- catalog ----------
router.get('/', (req, res) => {
  const search = (req.query.search || '').trim();
  const category = (req.query.category || '').trim();
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(req.query.limit) || 12));

  const where = [];
  const params = [];
  if (search) {
    where.push('(b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ?)');
    const s = `%${search}%`;
    params.push(s, s, s);
  }
  if (category) {
    where.push('b.category = ?');
    params.push(category);
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const total = db.prepare(`SELECT COUNT(*) AS c FROM books b ${whereSql}`).get(...params).c;
  const items = db
    .prepare(`${bookListSelect} ${whereSql} ORDER BY b.created_at DESC, b.id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);

  res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
});

router.get('/categories', (req, res) => {
  const rows = db.prepare("SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != '' ORDER BY category").all();
  res.json({ categories: rows.map((r) => r.category) });
});

router.get('/:id', (req, res) => {
  const book = getBookOr404(req.params.id, res);
  if (!book) return;

  const items = db.prepare('SELECT id, book_id, barcode, location, status, condition, created_at FROM book_items WHERE book_id = ? ORDER BY id').all(book.id);
  const files = db
    .prepare('SELECT id, book_id, original_name, format, size_bytes, pages, duration_seconds, created_at FROM ebook_files WHERE book_id = ? ORDER BY id')
    .all(book.id);

  const waiting = db
    .prepare("SELECT COUNT(*) AS c FROM reservations WHERE book_id = ? AND status = 'waiting'")
    .get(book.id).c;

  res.json({ ...book, items, files, reservations_waiting: waiting });
});

// ---------- book CRUD (librarian+) ----------
router.post('/', requireRole('librarian', 'admin'), (req, res) => {
  const { title, author, isbn, publisher, pubYear, ddc, category, language, description, coverPath } = req.body || {};
  if (!title || !author) return res.status(400).json({ error: 'กรุณาระบุชื่อเรื่องและผู้แต่ง' });

  const info = db
    .prepare(
      `INSERT INTO books (title, author, isbn, publisher, pub_year, ddc, category, language, description, cover_path, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(title).trim(),
      String(author).trim(),
      isbn ? String(isbn).trim() : null,
      publisher ? String(publisher).trim() : null,
      pubYear ? parseInt(pubYear) || null : null,
      ddc ? String(ddc).trim() : null,
      category ? String(category).trim() : null,
      language ? String(language).trim() : 'ไทย',
      description ? String(description).trim() : null,
      coverPath ? String(coverPath) : null,
      now()
    );

  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(info.lastInsertRowid);
  audit(req.user, 'book.create', 'book', book.id, book.title);
  res.status(201).json(book);
});

router.put('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const book = getBookOr404(req.params.id, res);
  if (!book) return;
  const b = req.body || {};

  db.prepare(
    `UPDATE books SET title = ?, author = ?, isbn = ?, publisher = ?, pub_year = ?, ddc = ?, category = ?, language = ?, description = ?, cover_path = ?
     WHERE id = ?`
  ).run(
    b.title !== undefined ? String(b.title).trim() : book.title,
    b.author !== undefined ? String(b.author).trim() : book.author,
    b.isbn !== undefined ? (b.isbn ? String(b.isbn).trim() : null) : book.isbn,
    b.publisher !== undefined ? (b.publisher ? String(b.publisher).trim() : null) : book.publisher,
    b.pubYear !== undefined ? (b.pubYear ? parseInt(b.pubYear) || null : null) : book.pub_year,
    b.ddc !== undefined ? (b.ddc ? String(b.ddc).trim() : null) : book.ddc,
    b.category !== undefined ? (b.category ? String(b.category).trim() : null) : book.category,
    b.language !== undefined ? (b.language ? String(b.language).trim() : 'ไทย') : book.language,
    b.description !== undefined ? (b.description ? String(b.description) : null) : book.description,
    b.coverPath !== undefined ? (b.coverPath ? String(b.coverPath) : null) : book.cover_path,
    book.id
  );

  audit(req.user, 'book.update', 'book', book.id, book.title);
  res.json(db.prepare('SELECT * FROM books WHERE id = ?').get(book.id));
});

router.delete('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const book = getBookOr404(req.params.id, res);
  if (!book) return;

  const hasHistory = db
    .prepare('SELECT COUNT(*) AS c FROM loans l JOIN book_items i ON i.id = l.item_id WHERE i.book_id = ?')
    .get(book.id).c;
  if (hasHistory > 0) {
    return res.status(409).json({ error: 'หนังสือเล่มนี้มีประวัติการยืม ไม่สามารถลบได้ (ปิดใช้งานสำเนาแทนได้)' });
  }

  db.prepare('DELETE FROM books WHERE id = ?').run(book.id);
  audit(req.user, 'book.delete', 'book', book.id, book.title);
  res.json({ ok: true });
});

// ---------- physical copies (librarian+) ----------
router.post('/:id/items', requireRole('librarian', 'admin'), (req, res) => {
  const book = getBookOr404(req.params.id, res);
  if (!book) return;

  const count = Math.min(20, Math.max(1, parseInt(req.body?.count) || 1));
  const location = req.body?.location ? String(req.body.location).trim() : null;

  const last = db
    .prepare("SELECT barcode FROM book_items WHERE book_id = ? ORDER BY id DESC LIMIT 1")
    .get(book.id);
  let seq = 0;
  if (last) {
    const m = /-(\d+)$/.exec(last.barcode);
    if (m) seq = parseInt(m[1]);
  }

  const insert = db.prepare(
    'INSERT INTO book_items (book_id, barcode, location, status, condition, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const created = [];
  for (let n = 0; n < count; n++) {
    seq += 1;
    const barcode = `LIB-${String(book.id).padStart(3, '0')}-${String(seq).padStart(3, '0')}`;
    const info = insert.run(book.id, barcode, location, 'available', 'good', now());
    created.push(db.prepare('SELECT id, book_id, barcode, location, status, condition, created_at FROM book_items WHERE id = ?').get(info.lastInsertRowid));
  }

  audit(req.user, 'item.create', 'book', book.id, `+${count} copies`);
  res.status(201).json({ items: created });
});

export const itemsRouter = Router();
itemsRouter.use(authenticate);
itemsRouter.use(requireRole('librarian', 'admin'));

// staff: look up a copy by its barcode (used at the loans desk)
itemsRouter.get('/by-barcode/:barcode', (req, res) => {
  const item = db
    .prepare(
      `SELECT i.*, b.title, b.author, b.cover_path
       FROM book_items i JOIN books b ON b.id = i.book_id
       WHERE i.barcode = ?`
    )
    .get(req.params.barcode.trim().toUpperCase());
  if (!item) return res.status(404).json({ error: 'ไม่พบบาร์โค้ดนี้ในระบบ' });
  const activeLoan = db
    .prepare(
      `SELECT l.id, l.due_date, u.full_name, u.username FROM loans l
       JOIN users u ON u.id = l.user_id WHERE l.item_id = ? AND l.status = 'active'`
    )
    .get(item.id);
  res.json({ item, activeLoan: activeLoan || null });
});

itemsRouter.put('/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'ไม่พบสำเนาหนังสือนี้' });
  const b = req.body || {};
  const status = ['available', 'checked_out', 'reserved', 'maintenance', 'lost'].includes(b.status) ? b.status : item.status;
  if (item.status === 'checked_out' && status !== 'checked_out') {
    return res.status(409).json({ error: 'สำเนานี้กำลังถูกยืมอยู่ กรุณารับคืนผ่านหน้า Loans Desk ก่อน' });
  }
  db.prepare('UPDATE book_items SET status = ?, location = ?, condition = ? WHERE id = ?').run(
    status,
    b.location !== undefined ? String(b.location).trim() : item.location,
    b.condition !== undefined ? String(b.condition).trim() : item.condition,
    item.id
  );
  audit(req.user, 'item.update', 'item', item.id, `${item.barcode} → ${status}`);
  res.json(db.prepare('SELECT id, book_id, barcode, location, status, condition, created_at FROM book_items WHERE id = ?').get(item.id));
});

itemsRouter.delete('/:id', (req, res) => {
  const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'ไม่พบสำเนาหนังสือนี้' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM loans WHERE item_id = ?').get(item.id).c;
  if (used > 0) return res.status(409).json({ error: 'สำเนานี้มีประวัติการยืม ลบไม่ได้ (เปลี่ยนสถานะเป็น lost/maintenance แทน)' });
  db.prepare('DELETE FROM book_items WHERE id = ?').run(item.id);
  audit(req.user, 'item.delete', 'item', item.id, item.barcode);
  res.json({ ok: true });
});

export default router;
