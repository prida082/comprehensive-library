import { Router } from 'express';
import { db, now, hoursFromNow, getSetting, audit } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

function hasAccess(user, fileId) {
  if (['librarian', 'admin'].includes(user.role)) return true;
  const loan = db
    .prepare('SELECT id FROM digital_loans WHERE ebook_file_id = ? AND user_id = ? AND active = 1 AND expires_at > ?')
    .get(fileId, user.id, now());
  return !!loan;
}

const loanSelect = `
  SELECT dl.*, f.format, f.original_name, f.pages, f.duration_seconds,
    b.id AS book_id, b.title, b.author, b.cover_path
  FROM digital_loans dl
  JOIN ebook_files f ON f.id = dl.ebook_file_id
  JOIN books b ON b.id = f.book_id
`;

// ---------- borrow digital ----------
router.post('/loans', (req, res) => {
  const fileId = parseInt(req.body?.ebookFileId);
  if (!fileId) return res.status(400).json({ error: 'กรุณาระบุ ebookFileId' });
  const file = db.prepare('SELECT * FROM ebook_files WHERE id = ?').get(fileId);
  if (!file) return res.status(404).json({ error: 'ไม่พบไฟล์สื่อดิจิทัลนี้' });

  const existing = db
    .prepare('SELECT * FROM digital_loans WHERE ebook_file_id = ? AND user_id = ? AND active = 1')
    .get(fileId, req.user.id);
  if (existing) {
    return res.status(409).json({ error: 'คุณยืมสื่อนี้อยู่แล้ว', loanId: existing.id });
  }

  const limit = parseInt(getSetting('digital_concurrent_limit', 3));
  const activeCount = db
    .prepare('SELECT COUNT(*) AS c FROM digital_loans WHERE user_id = ? AND active = 1 AND expires_at > ?')
    .get(req.user.id, now()).c;
  if (activeCount >= limit) {
    return res.status(409).json({ error: `ยืมสื่อดิจิทัลพร้อมกันครบโควตาแล้ว (สูงสุด ${limit} รายการ) กรุณาคืนรายการเก่าก่อน` });
  }

  const loanDays = parseInt(getSetting('digital_loan_days', 14));
  const info = db
    .prepare("INSERT INTO digital_loans (ebook_file_id, user_id, borrowed_at, expires_at, active) VALUES (?, ?, ?, ?, 1)")
    .run(fileId, req.user.id, now(), hoursFromNow(loanDays * 24));

  audit(req.user, 'digital.borrow', 'ebook_file', fileId, '');
  const loan = db.prepare(`${loanSelect} WHERE dl.id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ loan });
});

// ---------- my loans ----------
router.get('/loans/mine', (req, res) => {
  const rows = db.prepare(`${loanSelect} WHERE dl.user_id = ? ORDER BY dl.borrowed_at DESC`).all(req.user.id);
  const items = rows.map((r) => ({
    ...r,
    expired: r.active === 1 && r.expires_at <= now(),
    can_stream: r.active === 1 && r.expires_at > now(),
  }));
  res.json({ items });
});

// ---------- release (return digital) ----------
router.post('/loans/:id/release', (req, res) => {
  const loan = db.prepare('SELECT * FROM digital_loans WHERE id = ?').get(req.params.id);
  if (!loan) return res.status(404).json({ error: 'ไม่พบรายการยืมนี้' });
  if (loan.user_id !== req.user.id && !['librarian', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์' });
  }
  if (!loan.active) return res.status(409).json({ error: 'รายการนี้คืนไปแล้ว' });

  db.prepare('UPDATE digital_loans SET active = 0, returned_at = ? WHERE id = ?').run(now(), loan.id);
  audit(req.user, 'digital.release', 'ebook_file', loan.ebook_file_id, '');
  res.json({ ok: true });
});

// ---------- access check ----------
router.get('/files/:fileId/access', (req, res) => {
  const fileId = parseInt(req.params.fileId);
  const file = db.prepare('SELECT id, format, original_name, pages, duration_seconds FROM ebook_files WHERE id = ?').get(fileId);
  if (!file) return res.status(404).json({ error: 'ไม่พบไฟล์' });
  res.json({ can_stream: hasAccess(req.user, fileId), file });
});

// ---------- reading progress ----------
router.get('/progress/:fileId', (req, res) => {
  const fileId = parseInt(req.params.fileId);
  if (!hasAccess(req.user, fileId)) return res.status(403).json({ error: 'ยังไม่มีสิทธิ์เข้าถึงสื่อนี้ (ต้องยืมก่อน)' });
  const row = db
    .prepare('SELECT * FROM reading_progress WHERE user_id = ? AND ebook_file_id = ?')
    .get(req.user.id, fileId);
  res.json({ progress: row || { position: 0, percent: 0, total: 0 } });
});

router.post('/progress/:fileId', (req, res) => {
  const fileId = parseInt(req.params.fileId);
  if (!hasAccess(req.user, fileId)) return res.status(403).json({ error: 'ยังไม่มีสิทธิ์เข้าถึงสื่อนี้ (ต้องยืมก่อน)' });

  const position = Number(req.body?.position) || 0;
  const percent = Math.min(100, Math.max(0, Number(req.body?.percent) || 0));
  const total = Number(req.body?.total) || 0;
  const seconds = Math.min(600, Math.max(0, parseInt(req.body?.seconds) || 0));

  db.prepare(
    `INSERT INTO reading_progress (user_id, ebook_file_id, position, percent, total, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, ebook_file_id) DO UPDATE SET position = excluded.position, percent = excluded.percent, total = excluded.total, updated_at = excluded.updated_at`
  ).run(req.user.id, fileId, position, percent, total, now());

  if (seconds > 0) {
    db.prepare('INSERT INTO reading_sessions (user_id, ebook_file_id, seconds, occurred_at) VALUES (?, ?, ?, ?)')
      .run(req.user.id, fileId, seconds, now());
  }

  res.json({ ok: true });
});

// ---------- highlights & notes ----------
router.get('/highlights', (req, res) => {
  const fileId = parseInt(req.query.ebookFileId);
  if (!fileId) return res.status(400).json({ error: 'กรุณาระบุ ebookFileId' });
  const rows = db
    .prepare('SELECT * FROM highlights WHERE user_id = ? AND ebook_file_id = ? ORDER BY created_at DESC')
    .all(req.user.id, fileId);
  res.json({ items: rows });
});

router.post('/highlights', (req, res) => {
  const fileId = parseInt(req.body?.ebookFileId);
  const text = req.body?.text ? String(req.body.text).trim() : '';
  if (!fileId || !text) return res.status(400).json({ error: 'กรุณาระบุ ebookFileId และข้อความ' });
  if (!hasAccess(req.user, fileId)) return res.status(403).json({ error: 'ยังไม่มีสิทธิ์เข้าถึงสื่อนี้' });

  const info = db
    .prepare('INSERT INTO highlights (user_id, ebook_file_id, page, cfi, text, note, color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(
      req.user.id, fileId,
      req.body?.page ? parseInt(req.body.page) : null,
      req.body?.cfi ? String(req.body.cfi) : null,
      text.slice(0, 2000),
      req.body?.note ? String(req.body.note).slice(0, 2000) : null,
      ['yellow', 'green', 'blue', 'pink'].includes(req.body?.color) ? req.body.color : 'yellow',
      now()
    );
  res.status(201).json(db.prepare('SELECT * FROM highlights WHERE id = ?').get(info.lastInsertRowid));
});

router.delete('/highlights/:id', (req, res) => {
  const h = db.prepare('SELECT * FROM highlights WHERE id = ?').get(req.params.id);
  if (!h) return res.status(404).json({ error: 'ไม่พบรายการ' });
  if (h.user_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'ไม่มีสิทธิ์' });
  db.prepare('DELETE FROM highlights WHERE id = ?').run(h.id);
  res.json({ ok: true });
});

export default router;
