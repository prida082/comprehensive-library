import { Router } from 'express';
import { db, now, audit } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- list (all users — shown on book copies / desk) ----------
router.get('/', (req, res) => {
  const items = db
    .prepare(
      `SELECT br.*,
        (SELECT COUNT(*) FROM book_items i WHERE i.branch_id = br.id) AS items_count
       FROM branches br ORDER BY br.name`
    )
    .all();
  res.json({ items });
});

// ---------- create / update / delete (librarian+) ----------
router.post('/', requireRole('librarian', 'admin'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อสาขา' });
  const address = req.body?.address ? String(req.body.address).trim().slice(0, 300) : null;
  const info = db.prepare('INSERT INTO branches (name, address, created_at) VALUES (?, ?, ?)').run(name.slice(0, 120), address, now());
  audit(req.user, 'branch.create', 'branch', info.lastInsertRowid, name);
  res.status(201).json(db.prepare('SELECT * FROM branches WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const branch = db.prepare('SELECT * FROM branches WHERE id = ?').get(req.params.id);
  if (!branch) return res.status(404).json({ error: 'ไม่พบสาขานี้' });
  const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 120) : branch.name;
  const address = req.body?.address !== undefined ? (req.body.address ? String(req.body.address).trim().slice(0, 300) : null) : branch.address;
  if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อสาขา' });
  db.prepare('UPDATE branches SET name = ?, address = ? WHERE id = ?').run(name, address, branch.id);
  audit(req.user, 'branch.update', 'branch', branch.id, name);
  res.json(db.prepare('SELECT * FROM branches WHERE id = ?').get(branch.id));
});

router.delete('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const branch = db.prepare('SELECT * FROM branches WHERE id = ?').get(req.params.id);
  if (!branch) return res.status(404).json({ error: 'ไม่พบสาขานี้' });
  const used = db.prepare('SELECT COUNT(*) AS c FROM book_items WHERE branch_id = ?').get(branch.id).c;
  if (used > 0) return res.status(409).json({ error: `สาขานี้มีหนังสือ ${used} เล่มอยู่ ย้าย/แก้สาขาของเล่มก่อนลบ` });
  db.prepare('DELETE FROM branches WHERE id = ?').run(branch.id);
  audit(req.user, 'branch.delete', 'branch', branch.id, branch.name);
  res.json({ ok: true });
});

// ---------- transfers (librarian+) ----------
router.get('/transfers', requireRole('librarian', 'admin'), (req, res) => {
  const items = db
    .prepare(
      `SELECT t.*, i.barcode, b.title AS book_title,
         fb.name AS from_branch, tb.name AS to_branch,
         u.full_name AS transferred_by_name
       FROM item_transfers t
       JOIN book_items i ON i.id = t.item_id
       JOIN books b ON b.id = i.book_id
       LEFT JOIN branches fb ON fb.id = t.from_branch_id
       LEFT JOIN branches tb ON tb.id = t.to_branch_id
       LEFT JOIN users u ON u.id = t.transferred_by
       ORDER BY t.id DESC LIMIT 100`
    )
    .all();
  res.json({ items });
});

router.post('/transfers', requireRole('librarian', 'admin'), (req, res) => {
  const itemId = parseInt(req.body?.itemId);
  const toBranchId = parseInt(req.body?.toBranchId);
  if (!itemId) return res.status(400).json({ error: 'กรุณาระบุ itemId' });

  const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(itemId);
  if (!item) return res.status(404).json({ error: 'ไม่พบสำเนาหนังสือนี้' });

  let toBranch = null;
  if (toBranchId) {
    toBranch = db.prepare('SELECT * FROM branches WHERE id = ?').get(toBranchId);
    if (!toBranch) return res.status(404).json({ error: 'ไม่พบสาขาปลายทาง' });
    if (toBranch.id === item.branch_id) return res.status(409).json({ error: 'เล่มนี้อยู่สาขานี้อยู่แล้ว' });
  }

  db.prepare('INSERT INTO item_transfers (item_id, from_branch_id, to_branch_id, transferred_by, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(item.id, item.branch_id ?? null, toBranch?.id ?? null, req.user.id, now());
  db.prepare('UPDATE book_items SET branch_id = ? WHERE id = ?').run(toBranch?.id ?? null, item.id);
  audit(req.user, 'branch.transfer', 'item', item.id, `${item.barcode} → ${toBranch?.name || 'คลังกลาง'}`);
  res.json({ ok: true, branch: toBranch });
});

export default router;
