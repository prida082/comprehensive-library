import { Router } from 'express';
import { db, now, today, audit } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// ---------- rooms ----------
router.get('/', (req, res) => {
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  const rows = db
    .prepare(
      `SELECT r.*,
        (SELECT COUNT(*) FROM room_bookings bk WHERE bk.room_id = r.id AND bk.status = 'booked' AND bk.date >= ?) AS upcoming_bookings
       FROM rooms r ${isStaff ? '' : 'WHERE r.active = 1'} ORDER BY r.name`
    )
    .all(today());
  res.json({ items: rows });
});

router.post('/', requireRole('librarian', 'admin'), (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อห้อง' });
  const capacity = Math.min(200, Math.max(1, parseInt(req.body?.capacity) || 4));
  const description = req.body?.description ? String(req.body.description).trim().slice(0, 500) : null;
  const info = db.prepare('INSERT INTO rooms (name, capacity, description, active, created_at) VALUES (?, ?, ?, 1, ?)').run(name.slice(0, 120), capacity, description, now());
  audit(req.user, 'room.create', 'room', info.lastInsertRowid, name);
  res.status(201).json(db.prepare('SELECT * FROM rooms WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องนี้' });
  const b = req.body || {};
  const name = b.name !== undefined ? String(b.name).trim().slice(0, 120) : room.name;
  if (!name) return res.status(400).json({ error: 'กรุณาระบุชื่อห้อง' });
  const capacity = b.capacity !== undefined ? Math.min(200, Math.max(1, parseInt(b.capacity) || 4)) : room.capacity;
  const description = b.description !== undefined ? (b.description ? String(b.description).trim().slice(0, 500) : null) : room.description;
  const active = b.active !== undefined ? (b.active ? 1 : 0) : room.active;
  db.prepare('UPDATE rooms SET name = ?, capacity = ?, description = ?, active = ? WHERE id = ?').run(name, capacity, description, active, room.id);
  audit(req.user, 'room.update', 'room', room.id, name);
  res.json(db.prepare('SELECT * FROM rooms WHERE id = ?').get(room.id));
});

router.delete('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องนี้' });
  const used = db.prepare("SELECT COUNT(*) AS c FROM room_bookings WHERE room_id = ? AND status = 'booked' AND date >= ?").get(room.id, today()).c;
  if (used > 0) return res.status(409).json({ error: `มีการจอง ${used} รายการในอนาคต ยกเลิกหรือปิดใช้งานห้องแทน (ปิดใช้งานผ่านแก้ไข)` });
  db.prepare('DELETE FROM rooms WHERE id = ?').run(room.id);
  audit(req.user, 'room.delete', 'room', room.id, room.name);
  res.json({ ok: true });
});

// ---------- my bookings ----------
// (defined before /:id/bookings so "mine/all" isn't captured as a room id)
router.get('/mine/all', (req, res) => {
  const items = db
    .prepare(
      `SELECT bk.*, r.name AS room_name FROM room_bookings bk
       JOIN rooms r ON r.id = bk.room_id
       WHERE bk.user_id = ? AND bk.status = 'booked'
       ORDER BY bk.date DESC, bk.start_time DESC LIMIT 50`
    )
    .all(req.user.id);
  res.json({ items });
});

// ---------- bookings ----------
router.get('/:id/bookings', (req, res) => {
  const room = db.prepare('SELECT id FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องนี้' });
  const date = String(req.query.date || today());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'รูปแบบวันที่ไม่ถูกต้อง (YYYY-MM-DD)' });
  const items = db
    .prepare(
      `SELECT bk.*, u.full_name, u.username
       FROM room_bookings bk JOIN users u ON u.id = bk.user_id
       WHERE bk.room_id = ? AND bk.date = ? AND bk.status = 'booked'
       ORDER BY bk.start_time`
    )
    .all(room.id, date);
  res.json({ items });
});

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const OPEN = '08:00';
const CLOSE = '21:00';

router.post('/:id/bookings', (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: 'ไม่พบห้องนี้' });
  if (!room.active) return res.status(409).json({ error: 'ห้องนี้ปิดใช้งานอยู่' });

  const date = String(req.body?.date || '');
  const startTime = String(req.body?.startTime || '');
  const endTime = String(req.body?.endTime || '');
  const purpose = req.body?.purpose ? String(req.body.purpose).trim().slice(0, 300) : null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'กรุณาระบุวันที่ (YYYY-MM-DD)' });
  if (date < today()) return res.status(400).json({ error: 'ไม่สามารถจองย้อนหลังได้' });
  if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime)) return res.status(400).json({ error: 'รูปแบบเวลาไม่ถูกต้อง (HH:MM)' });
  if (startTime < OPEN || endTime > CLOSE || endTime <= startTime) {
    return res.status(400).json({ error: `เวลาจองต้องอยู่ระหว่าง ${OPEN}-${CLOSE} น. และเวลาสิ้นสุดต้องหลังเวลาเริ่ม` });
  }
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const hours = (eh * 60 + em - (sh * 60 + sm)) / 60;
  if (hours > 4) return res.status(400).json({ error: 'จองต่อครั้งได้ไม่เกิน 4 ชั่วโมง' });

  // limit: 2 upcoming bookings per member
  const mine = db
    .prepare("SELECT COUNT(*) AS c FROM room_bookings WHERE user_id = ? AND status = 'booked' AND (date > ? OR (date = ? AND end_time > ?))")
    .get(req.user.id, today(), today(), new Date().toTimeString().slice(0, 5)).c;
  if (mine >= 2) return res.status(409).json({ error: 'คุณมีรายการจองที่ยังไม่ถึงเวลาครบ 2 รายการแล้ว' });

  // overlap check (start < otherEnd AND end > otherStart)
  const conflict = db
    .prepare(
      `SELECT id FROM room_bookings
       WHERE room_id = ? AND date = ? AND status = 'booked' AND start_time < ? AND end_time > ?`
    )
    .get(room.id, date, endTime, startTime);
  if (conflict) return res.status(409).json({ error: 'ช่วงเวลานี้ถูกจองแล้ว กรุณาเลือกเวลาอื่น' });

  try {
    const info = db
      .prepare("INSERT INTO room_bookings (room_id, user_id, date, start_time, end_time, purpose, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'booked', ?)")
      .run(room.id, req.user.id, date, startTime, endTime, purpose, now());
    audit(req.user, 'room.book', 'room', room.id, `${room.name} ${date} ${startTime}-${endTime}`);
    res.status(201).json(db.prepare('SELECT * FROM room_bookings WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    // the partial UNIQUE index (room, date, start_time WHERE status='booked') is the
    // final guard against double-booking — translate it to a friendly 409
    if (String(e.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'ช่วงเวลานี้ถูกจองแล้ว กรุณาเลือกเวลาอื่น' });
    }
    throw e;
  }
});

// ---------- cancel booking (own or staff) ----------
router.delete('/bookings/:id', (req, res) => {
  const bk = db.prepare('SELECT * FROM room_bookings WHERE id = ?').get(req.params.id);
  if (!bk) return res.status(404).json({ error: 'ไม่พบรายการจองนี้' });
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  if (bk.user_id !== req.user.id && !isStaff) return res.status(403).json({ error: 'ไม่มีสิทธิ์ยกเลิกรายการของผู้อื่น' });
  if (bk.status !== 'booked') return res.status(409).json({ error: 'รายการนี้ยกเลิกไปแล้ว' });
  db.prepare("UPDATE room_bookings SET status = 'cancelled' WHERE id = ?").run(bk.id);
  audit(req.user, 'room.cancel', 'room', bk.room_id, `${bk.date} ${bk.start_time}-${bk.end_time}`);
  res.json({ ok: true });
});

export default router;
