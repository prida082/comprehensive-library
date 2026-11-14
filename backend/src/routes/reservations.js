import { Router } from 'express';
import { db, now, hoursFromNow, getSetting, audit, notify } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

const reservationSelect = `
  SELECT r.*, b.title, b.author, b.cover_path, b.isbn,
    u.username, u.full_name, u.email,
    i.barcode AS held_barcode
  FROM reservations r
  JOIN books b ON b.id = r.book_id
  JOIN users u ON u.id = r.user_id
  LEFT JOIN book_items i ON i.id = r.item_id
`;

// ---------- create ----------
router.post('/', (req, res) => {
  const bookId = parseInt(req.body?.bookId);
  if (!bookId) return res.status(400).json({ error: 'กรุณาระบุ bookId' });
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId);
  if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือเล่มนี้' });

  const available = db.prepare("SELECT COUNT(*) AS c FROM book_items WHERE book_id = ? AND status = 'available'").get(bookId).c;
  if (available > 0) {
    return res.status(409).json({ error: 'ขณะนี้มีสำเนาพร้อมให้ยืมอยู่ กรุณายืมได้เลยโดยไม่ต้องจองคิว' });
  }

  const dup = db
    .prepare("SELECT id FROM reservations WHERE book_id = ? AND user_id = ? AND status IN ('waiting','ready')")
    .get(bookId, req.user.id);
  if (dup) return res.status(409).json({ error: 'คุณมีรายการจองหนังสือเล่มนี้อยู่แล้ว' });

  const position = db.prepare("SELECT COUNT(*) AS c FROM reservations WHERE book_id = ? AND status = 'waiting'").get(bookId).c + 1;
  const info = db
    .prepare("INSERT INTO reservations (book_id, user_id, item_id, status, queued_at) VALUES (?, ?, NULL, 'waiting', ?)")
    .run(bookId, req.user.id, now());

  audit(req.user, 'reservation.create', 'book', bookId, `queue position ${position}`);
  const row = db.prepare(`${reservationSelect} WHERE r.id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ reservation: { ...row, queue_position: position } });
});

// ---------- list ----------
router.get('/', (req, res) => {
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  const where = [];
  const params = [];

  if (!isStaff || req.query.mine === '1') {
    where.push('r.user_id = ?');
    params.push(req.user.id);
  } else if (req.query.bookId) {
    where.push('r.book_id = ?');
    params.push(parseInt(req.query.bookId));
  } else if (req.query.status) {
    where.push('r.status = ?');
    params.push(String(req.query.status));
  }

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const rows = db
    .prepare(`${reservationSelect} ${whereSql} ORDER BY r.queued_at ASC LIMIT 300`)
    .all(...params);

  // compute queue position per book for waiting rows
  const waitingCounts = {};
  const items = rows.map((r) => {
    let queue_position = null;
    if (r.status === 'waiting') {
      waitingCounts[r.book_id] = (waitingCounts[r.book_id] || 0) + 1;
      queue_position = waitingCounts[r.book_id];
    }
    return { ...r, queue_position };
  });

  res.json({ items });
});

// ---------- cancel ----------
router.delete('/:id', (req, res) => {
  const r = db.prepare('SELECT * FROM reservations WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'ไม่พบรายการจองนี้' });

  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  if (!isStaff && r.user_id !== req.user.id) return res.status(403).json({ error: 'ไม่มีสิทธิ์ยกเลิกรายการของผู้อื่น' });
  if (r.status === 'fulfilled' || r.status === 'cancelled') {
    return res.status(409).json({ error: 'รายการนี้ปิดไปแล้ว' });
  }

  db.prepare("UPDATE reservations SET status = 'cancelled' WHERE id = ?").run(r.id);

  // if the cancelled one was holding an item, release it and promote the next in queue
  if (r.status === 'ready' && r.item_id) {
    db.prepare("UPDATE book_items SET status = 'available' WHERE id = ? AND status = 'reserved'").run(r.item_id);
    const next = db
      .prepare("SELECT * FROM reservations WHERE book_id = ? AND status = 'waiting' ORDER BY queued_at ASC, id ASC LIMIT 1")
      .get(r.book_id);
    if (next) {
      db.prepare("UPDATE book_items SET status = 'reserved' WHERE id = ?").run(r.item_id);
      db.prepare("UPDATE reservations SET status = 'ready', item_id = ?, ready_at = ?, expires_at = ? WHERE id = ?").run(
        r.item_id, now(), hoursFromNow(parseInt(getSetting('reservation_hold_hours', 48))), next.id
      );
      const bookTitle = db.prepare('SELECT title FROM books WHERE id = ?').get(r.book_id)?.title || '';
      notify(
        next.user_id, 'res_ready', `res-ready-${next.id}`,
        `หนังสือ "${bookTitle}" ที่คุณจองพร้อมให้รับแล้ว — รับได้ภายใน 48 ชั่วโมง`,
        '/shelf', { title: bookTitle }
      );
    }
  }

  audit(req.user, 'reservation.cancel', 'reservation', r.id, '');
  res.json({ ok: true });
});

export default router;
