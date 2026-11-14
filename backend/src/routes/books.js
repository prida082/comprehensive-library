import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { db, now, audit, COVERS_DIR } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- helpers ----------
const bookListSelect = `
  SELECT b.*,
    (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies_total,
    (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS copies_available,
    (SELECT COUNT(*) FROM ebook_files f WHERE f.book_id = b.id) AS digital_count,
    (SELECT COUNT(*) FROM reservations r WHERE r.book_id = b.id AND r.status IN ('waiting','ready')) AS reservations_active,
    (SELECT COALESCE(AVG(rating), 0) FROM book_reviews r WHERE r.book_id = b.id) AS avg_rating,
    (SELECT COUNT(*) FROM book_reviews r WHERE r.book_id = b.id) AS review_count
  FROM books b
`;

// per-user suffix: favorited flag (params order: user id comes first in SQL text)
const favoritedSelect = (userId) => [
  bookListSelect.replace('FROM books b', `, (SELECT COUNT(*) FROM favorites f WHERE f.book_id = b.id AND f.user_id = ?) AS favorited\n  FROM books b`),
  [userId],
];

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

  const [select, selectParams] = favoritedSelect(req.user.id);
  const total = db.prepare(`SELECT COUNT(*) AS c FROM books b ${whereSql}`).get(...params).c;
  const items = db
    .prepare(`${select} ${whereSql} ORDER BY b.created_at DESC, b.id DESC LIMIT ? OFFSET ?`)
    .all(...selectParams, ...params, limit, (page - 1) * limit);

  res.json({ items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });
});

router.get('/categories', (req, res) => {
  const rows = db.prepare("SELECT DISTINCT category FROM books WHERE category IS NOT NULL AND category != '' ORDER BY category").all();
  res.json({ categories: rows.map((r) => r.category) });
});

router.get('/:id', (req, res) => {
  const book = getBookOr404(req.params.id, res);
  if (!book) return;

  const items = db
    .prepare(
      `SELECT i.id, i.book_id, i.barcode, i.location, i.status, i.condition, i.created_at, i.branch_id, br.name AS branch_name
       FROM book_items i LEFT JOIN branches br ON br.id = i.branch_id
       WHERE i.book_id = ? ORDER BY i.id`
    )
    .all(book.id);
  const files = db
    .prepare('SELECT id, book_id, original_name, format, size_bytes, pages, duration_seconds, created_at FROM ebook_files WHERE book_id = ? ORDER BY id')
    .all(book.id);

  const waiting = db
    .prepare("SELECT COUNT(*) AS c FROM reservations WHERE book_id = ? AND status = 'waiting'")
    .get(book.id).c;

  const agg = db
    .prepare('SELECT COALESCE(AVG(rating), 0) AS avg, COUNT(*) AS count FROM book_reviews WHERE book_id = ?')
    .get(book.id);
  const favorited = !!db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND book_id = ?').get(req.user.id, book.id);

  res.json({
    ...book,
    items,
    files,
    reservations_waiting: waiting,
    avg_rating: Math.round(agg.avg * 10) / 10,
    review_count: agg.count,
    favorited,
  });
});

// ---------- related books (same category or author) ----------
router.get('/:id/related', (req, res) => {
  const book = getBookOr404(req.params.id, res);
  if (!book) return;

  const select = `
    SELECT b.*,
      (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id AND i.status = 'available') AS copies_available,
      (SELECT COUNT(*) FROM book_items i WHERE i.book_id = b.id) AS copies_total,
      (SELECT COUNT(*) FROM ebook_files f WHERE f.book_id = b.id) AS digital_count,
      (SELECT COALESCE(AVG(rating), 0) FROM book_reviews r WHERE r.book_id = b.id) AS avg_rating,
      (SELECT COUNT(*) FROM book_reviews r WHERE r.book_id = b.id) AS review_count
    FROM books b
    WHERE b.id != ? AND (b.category = ? OR b.author = ?)
    ORDER BY (b.category = ?) DESC, b.created_at DESC
    LIMIT 6`;
  const items = db.prepare(select).all(book.id, book.category ?? '', book.author, book.category ?? '');
  res.json({ items });
});

// ---------- ISBN metadata lookup (librarian+) — Open Library first, Google Books fallback ----------
router.get('/lookup-isbn/:isbn', requireRole('librarian', 'admin'), async (req, res) => {
  const isbn = String(req.params.isbn).replace(/[^0-9Xx]/g, '');
  if (isbn.length < 10) return res.status(400).json({ error: 'รูปแบบ ISBN ไม่ถูกต้อง' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    // 1) Open Library
    try {
      const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, { signal: controller.signal });
      if (r.ok) {
        const data = await r.json();
        const v = data[`ISBN:${isbn}`];
        if (v) {
          clearTimeout(timer);
          return res.json({
            source: 'openlibrary',
            title: v.title || null,
            subtitle: v.subtitle || null,
            author: (v.authors || []).map((a) => a.name).join(', ') || null,
            publisher: (v.publishers || []).map((p) => p.name)[0] || null,
            pubYear: v.publish_date ? parseInt(String(v.publish_date).match(/\d{4}/)?.[0]) || null : null,
            description: typeof v.notes === 'string' ? v.notes.slice(0, 2000) : v.excerpts?.[0]?.text?.slice(0, 2000) || null,
            categories: (v.subjects || []).slice(0, 8).map((s) => s.name),
            coverUrl: v.cover?.large || v.cover?.medium || null,
            isbn,
          });
        }
      }
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      console.error('[lookup-isbn] openlibrary failed:', e.message);
    }

    // 2) Google Books
    const r2 = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`, { signal: controller.signal });
    if (r2.ok) {
      const data = await r2.json();
      const v = data.items?.[0]?.volumeInfo;
      if (v) {
        return res.json({
          source: 'googlebooks',
          title: v.title || null,
          subtitle: v.subtitle || null,
          author: (v.authors || []).join(', ') || null,
          publisher: v.publisher || null,
          pubYear: v.publishedDate ? parseInt(v.publishedDate.slice(0, 4)) || null : null,
          description: v.description ? String(v.description).slice(0, 2000) : null,
          categories: v.categories || [],
          coverUrl: v.imageLinks?.thumbnail?.replace('http://', 'https://') || v.imageLinks?.smallThumbnail?.replace('http://', 'https://') || null,
          isbn,
        });
      }
    }
    return res.status(404).json({ error: 'ไม่พบข้อมูลหนังสือจาก ISBN นี้' });
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'เชื่อมต่อบริการค้นหาหมดเวลา' : `ค้นหาไม่สำเร็จ (${e.message})`;
    return res.status(502).json({ error: msg });
  } finally {
    clearTimeout(timer);
  }
});

// ---------- download a cover image from a URL (librarian+) ----------
router.post('/import-cover', requireRole('librarian', 'admin'), async (req, res) => {
  const url = String(req.body?.url || '');
  if (!/^https:\/\//.test(url)) return res.status(400).json({ error: 'URL รูปต้องเป็น https' });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch(url, { signal: controller.signal });
    if (!r.ok) return res.status(502).json({ error: `ดาวน์โหลดปกไม่สำเร็จ (${r.status})` });
    const type = (r.headers.get('content-type') || '').split(';')[0];
    const ext = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' }[type];
    if (!ext) return res.status(400).json({ error: `ไฟล์ไม่ใช่รูปภาพ (${type || 'unknown'})` });
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) return res.status(400).json({ error: 'รูปใหญ่เกิน 5MB' });
    if (buf.length < 100) return res.status(400).json({ error: 'ไฟล์รูปว่างเปล่า' });

    const name = `imp-${crypto.randomUUID()}${ext}`;
    fs.writeFileSync(path.join(COVERS_DIR, name), buf);
    audit(req.user, 'book.import_cover', 'book', req.body?.bookId ?? 0, name);
    res.status(201).json({ path: `covers/${name}` });
  } catch (e) {
    const msg = e.name === 'AbortError' ? 'ดาวน์โหลดหมดเวลา' : `ดาวน์โหลดไม่สำเร็จ (${e.message})`;
    res.status(502).json({ error: msg });
  } finally {
    clearTimeout(timer);
  }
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
  let branchId = null;
  if (req.body?.branchId) {
    const branch = db.prepare('SELECT id FROM branches WHERE id = ?').get(parseInt(req.body.branchId));
    if (!branch) return res.status(404).json({ error: 'ไม่พบสาขานี้' });
    branchId = branch.id;
  } else {
    const first = db.prepare('SELECT branch_id FROM book_items WHERE book_id = ? AND branch_id IS NOT NULL LIMIT 1').get(book.id);
    branchId = first?.branch_id ?? null;
  }

  const last = db
    .prepare("SELECT barcode FROM book_items WHERE book_id = ? ORDER BY id DESC LIMIT 1")
    .get(book.id);
  let seq = 0;
  if (last) {
    const m = /-(\d+)$/.exec(last.barcode);
    if (m) seq = parseInt(m[1]);
  }

  const insert = db.prepare(
    'INSERT INTO book_items (book_id, barcode, location, status, condition, branch_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const created = [];
  for (let n = 0; n < count; n++) {
    seq += 1;
    const barcode = `LIB-${String(book.id).padStart(3, '0')}-${String(seq).padStart(3, '0')}`;
    const info = insert.run(book.id, barcode, location, 'available', 'good', branchId, now());
    created.push(
      db
        .prepare(
          `SELECT i.id, i.book_id, i.barcode, i.location, i.status, i.condition, i.created_at, i.branch_id, br.name AS branch_name
           FROM book_items i LEFT JOIN branches br ON br.id = i.branch_id WHERE i.id = ?`
        )
        .get(info.lastInsertRowid)
    );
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
  let branchId = item.branch_id;
  if (b.branchId !== undefined) {
    if (b.branchId === null || b.branchId === '') {
      branchId = null;
    } else {
      const branch = db.prepare('SELECT id FROM branches WHERE id = ?').get(parseInt(b.branchId));
      if (!branch) return res.status(404).json({ error: 'ไม่พบสาขานี้' });
      branchId = branch.id;
    }
  }
  db.prepare('UPDATE book_items SET status = ?, location = ?, condition = ?, branch_id = ? WHERE id = ?').run(
    status,
    b.location !== undefined ? String(b.location).trim() : item.location,
    b.condition !== undefined ? String(b.condition).trim() : item.condition,
    branchId,
    item.id
  );
  audit(req.user, 'item.update', 'item', item.id, `${item.barcode} → ${status}`);
  res.json(
    db
      .prepare(
        `SELECT i.id, i.book_id, i.barcode, i.location, i.status, i.condition, i.created_at, i.branch_id, br.name AS branch_name
         FROM book_items i LEFT JOIN branches br ON br.id = i.branch_id WHERE i.id = ?`
      )
      .get(item.id)
  );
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
