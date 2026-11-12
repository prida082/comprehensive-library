import { Router } from 'express';
import { db, audit } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// list users (staff)
router.get('/', requireRole('librarian', 'admin'), (req, res) => {
  const role = (req.query.role || '').trim();
  const search = (req.query.search || '').trim().toLowerCase();
  const where = [];
  const params = [];
  if (role) {
    where.push('role = ?');
    params.push(role);
  }
  if (search) {
    where.push('(LOWER(username) LIKE ? OR LOWER(full_name) LIKE ? OR LOWER(email) LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const rows = db
    .prepare(
      `SELECT id, username, email, full_name, role, member_type, status, created_at,
         (SELECT COUNT(*) FROM loans l WHERE l.user_id = users.id AND l.status = 'active') AS active_loans
       FROM users ${whereSql} ORDER BY created_at DESC LIMIT 500`
    )
    .all(...params);
  res.json({ items: rows });
});

// update a user — role changes are admin-only; type/status librarian+
router.put('/:id', requireRole('librarian', 'admin'), (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'ไม่พบผู้ใช้นี้' });

  const b = req.body || {};
  const next = {
    role: user.role,
    member_type: ['student', 'teacher', 'general'].includes(b.member_type) ? b.member_type : user.member_type,
    status: ['active', 'blocked'].includes(b.status) ? b.status : user.status,
  };

  if (b.role !== undefined && b.role !== user.role) {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'เฉพาะ Super Admin เท่านั้นที่เปลี่ยนบทบาทได้' });
    if (!['admin', 'librarian', 'member'].includes(b.role)) return res.status(400).json({ error: 'บทบาทไม่ถูกต้อง' });
    if (user.id === req.user.id) return res.status(409).json({ error: 'ไม่สามารถเปลี่ยนบทบาทของตนเองได้' });
    next.role = b.role;
  }
  if (next.status === 'blocked' && user.id === req.user.id) {
    return res.status(409).json({ error: 'ไม่สามารถระงับบัญชีของตนเองได้' });
  }

  db.prepare('UPDATE users SET role = ?, member_type = ?, status = ? WHERE id = ?').run(
    next.role, next.member_type, next.status, user.id
  );
  audit(req.user, 'user.update', 'user', user.id, `role=${next.role} type=${next.member_type} status=${next.status}`);

  res.json(
    db.prepare('SELECT id, username, email, full_name, role, member_type, status, created_at FROM users WHERE id = ?').get(user.id)
  );
});

export default router;
