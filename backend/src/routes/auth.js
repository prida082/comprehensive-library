import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, now, audit, notify } from '../db.js';
import { signToken, authenticate, publicUser } from '../auth.js';

const router = Router();

router.post('/register', (req, res) => {
  const { username, email, password, fullName, memberType } = req.body || {};
  if (!username || !email || !password || !fullName) {
    return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบถ้วน (username, email, password, fullName)' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร' });
  }
  const type = ['student', 'teacher', 'general'].includes(memberType) ? memberType : 'general';

  const exists = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
  if (exists) return res.status(409).json({ error: 'ชื่อผู้ใช้หรืออีเมลนี้ถูกใช้งานแล้ว' });

  const info = db
    .prepare(
      `INSERT INTO users (username, email, password_hash, full_name, role, member_type, status, created_at)
       VALUES (?, ?, ?, ?, 'member', ?, 'active', ?)`
    )
    .run(String(username).trim().toLowerCase(), String(email).trim().toLowerCase(), bcrypt.hashSync(String(password), 10), String(fullName).trim(), type, now());

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  audit(user, 'register', 'user', user.id, `member_type=${type}`);
  notify(user.id, 'welcome', `welcome-${user.id}`, 'ยินดีต้อนรับเข้าสู่ห้องสมุด! เริ่มต้นค้นหาหนังสือที่คุณสนใจได้เลย', '/', { name: user.full_name });
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน' });

  const user = db
    .prepare('SELECT * FROM users WHERE username = ? OR email = ?')
    .get(String(username).trim().toLowerCase(), String(username).trim().toLowerCase());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash)) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อเจ้าหน้าที่' });
  }

  audit(user, 'login', 'user', user.id, '');
  res.json({ token: signToken(user), user: publicUser(user) });
});

router.get('/me', authenticate, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

// update own profile (name / email)
router.put('/me', authenticate, (req, res) => {
  const fullName = req.body?.fullName !== undefined ? String(req.body.fullName).trim() : req.user.full_name;
  const email = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : req.user.email;
  if (!fullName || !email) return res.status(400).json({ error: 'กรุณากรอกชื่อและอีเมลให้ครบถ้วน' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'รูปแบบอีเมลไม่ถูกต้อง' });

  const dup = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.user.id);
  if (dup) return res.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });

  db.prepare('UPDATE users SET full_name = ?, email = ? WHERE id = ?').run(fullName, email, req.user.id);
  audit(req.user, 'user.update_profile', 'user', req.user.id, '');

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
});

// change own password
router.put('/password', authenticate, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) return res.status(400).json({ error: 'กรุณากรอกรหัสผ่านให้ครบถ้วน' });
  if (String(newPassword).length < 6) return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(String(currentPassword), user.password_hash)) {
    return res.status(401).json({ error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(String(newPassword), 10), user.id);
  audit(user, 'user.change_password', 'user', user.id, '');
  res.json({ ok: true });
});

export default router;
