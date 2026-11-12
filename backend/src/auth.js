import jwt from 'jsonwebtoken';
import { db } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES || '12h' }
  );
}

/** Verifies Bearer header or ?token= query param, loads the user, attaches req.user. */
export function authenticate(req, res, next) {
  let token = null;
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) token = header.slice(7);
  if (!token && req.query.token) token = String(req.query.token);
  if (!token) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ (Authentication required)' });

  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'โทเคนไม่ถูกต้องหรือหมดอายุ (Invalid or expired token)' });
  }

  const user = db
    .prepare('SELECT id, username, email, full_name, role, member_type, status, avatar_path, created_at FROM users WHERE id = ?')
    .get(payload.id);
  if (!user) return res.status(401).json({ error: 'ไม่พบบัญชีผู้ใช้' });
  if (user.status !== 'active') return res.status(403).json({ error: 'บัญชีนี้ถูกระงับการใช้งาน' });

  req.user = user;
  next();
}

/** RBAC guard — usage: router.post('/', authenticate, requireRole('librarian','admin'), handler) */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงรายการนี้' });
    }
    next();
  };
}

export function publicUser(user) {
  if (!user) return null;
  const { id, username, email, full_name, role, member_type, status, avatar_path, created_at } = user;
  return { id, username, email, full_name, role, member_type, status, avatar_path, created_at };
}
