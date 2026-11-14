import { Router } from 'express';
import { db, now, today, daysBetween, notify } from '../db.js';
import { authenticate } from '../auth.js';

const router = Router();
router.use(authenticate);

/**
 * Reminder sweep — runs on list. Creates (deduped) notifications for:
 *  - physical loans due within 3 days / due today / overdue (daily while overdue)
 *  - digital loans expiring within 72 hours
 * The `title` column is the stable dedup key; `data` carries params for client-side i18n.
 */
export function ensureReminders(userId) {
  const t = today();

  const physical = db
    .prepare(
      `SELECT l.id, l.due_date, b.title FROM loans l
       JOIN book_items i ON i.id = l.item_id JOIN books b ON b.id = i.book_id
       WHERE l.user_id = ? AND l.status = 'active'`
    )
    .all(userId);
  for (const l of physical) {
    const left = daysBetween(t, l.due_date); // negative = overdue
    if (left === 0) {
      notify(userId, 'due_today', `due-today-${l.id}`, `หนังสือ "${l.title}" ครบกำหนดคืนวันนี้`, '/shelf', { title: l.title });
    } else if (left > 0 && left <= 3) {
      notify(userId, 'due_soon', `due-soon-${l.id}`, `หนังสือ "${l.title}" จะครบกำหนดคืนในอีก ${left} วัน`, '/shelf', { title: l.title, days: left });
    } else if (left < 0) {
      notify(userId, 'overdue', `overdue-${l.id}-${t}`, `หนังสือ "${l.title}" เกินกำหนดคืนแล้ว ${-left} วัน — กรุณานำมาคืน`, '/shelf', { title: l.title, days: -left });
    }
  }

  const digital = db
    .prepare(
      `SELECT dl.id, dl.expires_at, b.title FROM digital_loans dl
       JOIN ebook_files f ON f.id = dl.ebook_file_id JOIN books b ON b.id = f.book_id
       WHERE dl.user_id = ? AND dl.active = 1 AND dl.expires_at > ?`
    )
    .all(userId, now());
  for (const d of digital) {
    const hoursLeft = Math.round((new Date(d.expires_at) - Date.now()) / 3600000);
    if (hoursLeft <= 72) {
      notify(userId, 'digital_expiring', `dig-exp-${d.id}`, `สื่อดิจิทัล "${d.title}" จะหมดอายุในอีก ${Math.max(1, hoursLeft)} ชั่วโมง`, '/shelf', { title: d.title, hours: hoursLeft });
    }
  }
}

// ---------- list (with reminder sweep) ----------
router.get('/', (req, res) => {
  ensureReminders(req.user.id);
  const items = db
    .prepare('SELECT id, type, title, body, link, data, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30')
    .all(req.user.id);
  const unread = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL').get(req.user.id).c;
  res.json({ items: items.map((n) => ({ ...n, data: n.data ? JSON.parse(n.data) : null })), unread });
});

router.get('/unread-count', (req, res) => {
  ensureReminders(req.user.id);
  const unread = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND read_at IS NULL').get(req.user.id).c;
  res.json({ unread });
});

// ---------- mark read ----------
router.post('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(now(), req.user.id);
  res.json({ ok: true });
});

router.post('/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL').run(now(), req.params.id, req.user.id);
  res.json({ ok: true });
});

export default router;
