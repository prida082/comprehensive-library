import { Router } from 'express';
import { db, now, today, daysFromToday, addDays, daysBetween, hoursFromNow, getSetting, audit, notify } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

const loanSelect = `
  SELECT l.*,
    i.barcode, i.location,
    b.id AS book_id, b.title, b.author, b.cover_path,
    u.username, u.full_name, u.member_type, u.email
  FROM loans l
  JOIN book_items i ON i.id = l.item_id
  JOIN books b ON b.id = i.book_id
  JOIN users u ON u.id = l.user_id
`;

function ruleFor(memberType) {
  return db.prepare('SELECT * FROM borrow_rules WHERE member_type = ?').get(memberType) ||
    { max_loans: 3, loan_days: 7, renew_days: 7, max_renews: 1, fine_per_day: 5 };
}

function withFlags(loan) {
  return {
    ...loan,
    is_overdue: loan.status === 'active' && loan.due_date < today(),
    fine_due: loan.fine_paid ? 0 : loan.fine_amount,
  };
}

// ---------- list ----------
router.get('/', (req, res) => {
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  const where = [];
  const params = [];

  let userId = req.query.userId ? parseInt(req.query.userId) : null;
  if (!isStaff) userId = req.user.id; // members only see their own loans
  if (userId) {
    where.push('l.user_id = ?');
    params.push(userId);
  }

  const status = (req.query.status || 'all').trim();
  if (status === 'active') where.push("l.status = 'active'");
  else if (status === 'returned') where.push("l.status = 'returned'");
  else if (status === 'overdue') where.push("l.status = 'active' AND l.due_date < ?");

  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const rows = db
    .prepare(`${loanSelect} ${whereSql} ORDER BY l.borrowed_at DESC LIMIT 300`)
    .all(...params, ...(status === 'overdue' ? [today()] : []));

  res.json({ items: rows.map(withFlags) });
});

// ---------- borrow (checkout) ----------
router.post('/', (req, res) => {
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  const targetUserId = isStaff && req.body?.userId ? parseInt(req.body.userId) : req.user.id;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId);
  if (!user) return res.status(404).json({ error: 'ไม่พบสมาชิกนี้' });
  if (user.status !== 'active') return res.status(409).json({ error: 'บัญชีสมาชิกถูกระงับการใช้งาน' });

  const itemId = req.body?.itemId ? parseInt(req.body.itemId) : null;
  if (!itemId) return res.status(400).json({ error: 'กรุณาระบุรหัสสำเนาหนังสือ (itemId)' });
  const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(itemId);
  if (!item) return res.status(404).json({ error: 'ไม่พบสำเนาหนังสือนี้' });
  if (item.status !== 'available') {
    // exception: the item may be 'reserved' and held for THIS member's ready reservation
    const heldForUser =
      item.status === 'reserved' &&
      !!db.prepare("SELECT id FROM reservations WHERE item_id = ? AND user_id = ? AND status = 'ready'")
        .get(item.id, user.id);
    if (!heldForUser) {
      return res.status(409).json({ error: 'สำเนานี้ไม่พร้อมให้ยืมในขณะนี้ (สถานะ: ' + item.status + ')' });
    }
  }

  const rule = ruleFor(user.member_type);
  const activeCount = db.prepare("SELECT COUNT(*) AS c FROM loans WHERE user_id = ? AND status = 'active'").get(user.id).c;
  if (activeCount >= rule.max_loans) {
    return res.status(409).json({ error: `สมาชิกยืมครบโควตาแล้ว (สูงสุด ${rule.max_loans} รายการ)` });
  }

  const info = db
    .prepare("INSERT INTO loans (item_id, user_id, borrowed_at, due_date, renew_count, status, fine_amount, fine_paid) VALUES (?, ?, ?, ?, 0, 'active', 0, 0)")
    .run(item.id, user.id, now(), daysFromToday(rule.loan_days));
  db.prepare("UPDATE book_items SET status = 'checked_out' WHERE id = ?").run(item.id);

  // if this item was being held for a ready reservation, fulfill it
  const ready = db
    .prepare("SELECT * FROM reservations WHERE item_id = ? AND status = 'ready'")
    .get(item.id);
  if (ready) {
    db.prepare("UPDATE reservations SET status = 'fulfilled' WHERE id = ?").run(ready.id);
  }

  audit(req.user, 'loan.borrow', 'loan', info.lastInsertRowid, `${user.username} ← ${item.barcode}`);
  const loan = db.prepare(`${loanSelect} WHERE l.id = ?`).get(info.lastInsertRowid);
  res.status(201).json({ loan: withFlags(loan) });
});

// ---------- batch borrow (multiple copies in one request — desk rapid checkout) ----------
router.post('/batch', (req, res) => {
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  const targetUserId = isStaff && req.body?.userId ? parseInt(req.body.userId) : req.user.id;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(targetUserId);
  if (!user) return res.status(404).json({ error: 'ไม่พบสมาชิกนี้' });
  if (user.status !== 'active') return res.status(409).json({ error: 'บัญชีสมาชิกถูกระงับการใช้งาน' });

  const itemIds = [...new Set((Array.isArray(req.body?.items) ? req.body.items : [])
    .map((n) => parseInt(n)).filter(Boolean))];
  if (itemIds.length === 0) return res.status(400).json({ error: 'กรุณาระบุรายการสำเนา (items)' });

  const rule = ruleFor(user.member_type);
  let activeCount = db.prepare("SELECT COUNT(*) AS c FROM loans WHERE user_id = ? AND status = 'active'").get(user.id).c;

  const insert = db.prepare(
    "INSERT INTO loans (item_id, user_id, borrowed_at, due_date, renew_count, status, fine_amount, fine_paid) VALUES (?, ?, ?, ?, 0, 'active', 0, 0)"
  );
  const results = [];
  for (const itemId of itemIds) {
    const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(itemId);
    if (!item) { results.push({ itemId, ok: false, error: 'ไม่พบสำเนาหนังสือนี้' }); continue; }
    if (item.status !== 'available') {
      const heldForUser =
        item.status === 'reserved' &&
        !!db.prepare("SELECT id FROM reservations WHERE item_id = ? AND user_id = ? AND status = 'ready'")
          .get(item.id, user.id);
      if (!heldForUser) { results.push({ itemId, ok: false, error: 'สำเนานี้ไม่พร้อมให้ยืม (สถานะ: ' + item.status + ')' }); continue; }
    }
    if (activeCount >= rule.max_loans) {
      results.push({ itemId, ok: false, error: `ยืมครบโควตาแล้ว (สูงสุด ${rule.max_loans} รายการ)` });
      continue;
    }

    const info = insert.run(item.id, user.id, now(), daysFromToday(rule.loan_days));
    activeCount += 1;
    db.prepare("UPDATE book_items SET status = 'checked_out' WHERE id = ?").run(item.id);
    const ready = db.prepare("SELECT * FROM reservations WHERE item_id = ? AND status = 'ready'").get(item.id);
    if (ready) db.prepare("UPDATE reservations SET status = 'fulfilled' WHERE id = ?").run(ready.id);
    audit(req.user, 'loan.borrow_batch', 'loan', info.lastInsertRowid, `${user.username} ← ${item.barcode}`);
    results.push({ itemId, ok: true, loan: withFlags(db.prepare(`${loanSelect} WHERE l.id = ?`).get(info.lastInsertRowid)) });
  }

  res.status(201).json({ results, borrowed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
});

// ---------- return ----------
router.post('/:id/return', (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) return res.status(404).json({ error: 'ไม่พบรายการยืมนี้' });
  if (loan.status !== 'active') return res.status(409).json({ error: 'รายการนี้ถูกคืนไปแล้ว' });

  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  if (!isStaff && loan.user_id !== req.user.id) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์คืนรายการของผู้อื่น' });
  }

  const borrower = db.prepare('SELECT * FROM users WHERE id = ?').get(loan.user_id);
  const rule = ruleFor(borrower.member_type);
  const overdueDays = Math.max(0, daysBetween(loan.due_date, today()));
  const fine = overdueDays * rule.fine_per_day;

  db.prepare("UPDATE loans SET status = 'returned', returned_at = ?, fine_amount = ? WHERE id = ?").run(now(), fine, loan.id);

  const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(loan.item_id);
  const nextWaiting = db
    .prepare("SELECT * FROM reservations WHERE book_id = ? AND status = 'waiting' ORDER BY queued_at ASC, id ASC LIMIT 1")
    .get(item.book_id);

  if (nextWaiting) {
    db.prepare("UPDATE book_items SET status = 'reserved' WHERE id = ?").run(item.id);
    db.prepare("UPDATE reservations SET status = 'ready', item_id = ?, ready_at = ?, expires_at = ? WHERE id = ?").run(
      item.id, now(), hoursFromNow(parseInt(getSetting('reservation_hold_hours', 48))), nextWaiting.id
    );
    const bookTitle = db.prepare('SELECT title FROM books WHERE id = ?').get(item.book_id)?.title || '';
    notify(
      nextWaiting.user_id, 'res_ready', `res-ready-${nextWaiting.id}`,
      `หนังสือ "${bookTitle}" ที่คุณจองพร้อมให้รับแล้ว — รับได้ภายใน 48 ชั่วโมง`,
      '/shelf', { title: bookTitle }
    );
  } else {
    db.prepare("UPDATE book_items SET status = 'available' WHERE id = ?").run(item.id);
  }

  if (fine > 0) {
    notify(loan.user_id, 'fine', `fine-${loan.id}`, `คืนเกินกำหนด ${overdueDays} วัน — ค่าปรับ ${fine} บาท กรุณาชำระที่เคาน์เตอร์`, '/shelf');
  }

  audit(req.user, 'loan.return', 'loan', loan.id, overdueDays > 0 ? `overdue ${overdueDays}d, fine ${fine}` : 'on time');
  const updated = db.prepare(`${loanSelect} WHERE l.id = ?`).get(loan.id);
  res.json({
    loan: withFlags(updated),
    fine,
    overdue_days: overdueDays,
    reserved_for: nextWaiting ? db.prepare('SELECT full_name FROM users WHERE id = ?').get(nextWaiting.user_id)?.full_name : null,
  });
});

// ---------- renew ----------
router.post('/:id/renew', (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) return res.status(404).json({ error: 'ไม่พบรายการยืมนี้' });
  if (loan.status !== 'active') return res.status(409).json({ error: 'รายการนี้คืนไปแล้ว ต่ออายุไม่ได้' });

  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  if (!isStaff && loan.user_id !== req.user.id) {
    return res.status(403).json({ error: 'ไม่มีสิทธิ์ต่ออายุรายการของผู้อื่น' });
  }

  const item = db.prepare('SELECT * FROM book_items WHERE id = ?').get(loan.item_id);
  const waiting = db.prepare("SELECT COUNT(*) AS c FROM reservations WHERE book_id = ? AND status = 'waiting'").get(item.book_id).c;
  if (waiting > 0) {
    return res.status(409).json({ error: 'มีผู้จองคิวรอหนังสือเล่มนี้อยู่ ไม่สามารถต่ออายุได้' });
  }

  const borrower = db.prepare('SELECT * FROM users WHERE id = ?').get(loan.user_id);
  const rule = ruleFor(borrower.member_type);
  if (loan.renew_count >= rule.max_renews) {
    return res.status(409).json({ error: `ต่ออายุครบจำนวนครั้งแล้ว (สูงสุด ${rule.max_renews} ครั้ง)` });
  }

  const base = loan.due_date > today() ? loan.due_date : today();
  const newDue = addDays(base, rule.renew_days);
  db.prepare('UPDATE loans SET due_date = ?, renew_count = renew_count + 1 WHERE id = ?').run(newDue, loan.id);

  audit(req.user, 'loan.renew', 'loan', loan.id, `due → ${newDue}`);
  const updated = db.prepare(`${loanSelect} WHERE l.id = ?`).get(loan.id);
  res.json({ loan: withFlags(updated) });
});

// ---------- pay fine ----------
router.post('/:id/pay', requireRole('librarian', 'admin'), (req, res) => {
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!loan) return res.status(404).json({ error: 'ไม่พบรายการยืมนี้' });
  if (!loan.fine_amount) return res.status(409).json({ error: 'รายการนี้ไม่มีค่าปรับ' });
  if (loan.fine_paid) return res.status(409).json({ error: 'ค่าปรับรายการนี้ชำระแล้ว' });

  const amount = req.body?.amount !== undefined ? Math.max(0, Number(req.body.amount)) : loan.fine_amount;
  const method = ['cash', 'transfer', 'qr'].includes(req.body?.method) ? req.body.method : 'cash';

  db.prepare('INSERT INTO payments (user_id, loan_id, amount, method, paid_at, recorded_by) VALUES (?, ?, ?, ?, ?, ?)')
    .run(loan.user_id, loan.id, amount, method, now(), req.user.id);
  db.prepare('UPDATE loans SET fine_paid = 1 WHERE id = ?').run(loan.id);

  audit(req.user, 'loan.pay_fine', 'loan', loan.id, `amount=${amount} method=${method}`);
  const updated = db.prepare(`${loanSelect} WHERE l.id = ?`).get(loan.id);
  res.json({ loan: withFlags(updated) });
});

// ---------- borrowing rules (read) ----------
router.get('/rules', (req, res) => {
  res.json({ rules: db.prepare('SELECT * FROM borrow_rules ORDER BY member_type').all() });
});

export default router;
