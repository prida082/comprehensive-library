import { Router } from 'express';
import { db, now, audit, getSetting, setSetting } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

const SETTING_KEYS = ['digital_concurrent_limit', 'digital_loan_days', 'reservation_hold_hours'];
const DEFAULTS = { digital_concurrent_limit: 3, digital_loan_days: 14, reservation_hold_hours: 48 };
const RULE_FIELDS = ['member_type', 'max_loans', 'loan_days', 'renew_days', 'max_renews', 'fine_per_day'];

// ---------- read (any signed-in user; the register page uses the rules) ----------
router.get('/', (req, res) => {
  const settings = {};
  for (const key of SETTING_KEYS) {
    settings[key] = parseInt(getSetting(key, DEFAULTS[key])) || DEFAULTS[key];
  }
  const rules = db.prepare('SELECT * FROM borrow_rules ORDER BY member_type').all();
  res.json({ settings, rules });
});

// ---------- update system settings (librarian+) ----------
router.put('/', requireRole('librarian', 'admin'), (req, res) => {
  const b = req.body || {};
  const changed = [];
  for (const key of SETTING_KEYS) {
    if (b[key] === undefined) continue;
    const val = parseInt(b[key]);
    if (isNaN(val) || val < 1 || val > 365) {
      return res.status(400).json({ error: `ค่าของ ${key} ต้องเป็นตัวเลข 1-365` });
    }
    setSetting(key, val);
    changed.push(`${key}=${val}`);
  }
  if (changed.length) {
    audit(req.user, 'settings.update', 'settings', 0, changed.join(', '));
  }
  const settings = {};
  for (const key of SETTING_KEYS) {
    settings[key] = parseInt(getSetting(key, DEFAULTS[key])) || DEFAULTS[key];
  }
  res.json({ settings });
});

// ---------- update borrowing rules (librarian+) ----------
router.put('/rules', requireRole('librarian', 'admin'), (req, res) => {
  const rules = req.body?.rules;
  if (!Array.isArray(rules)) return res.status(400).json({ error: 'กรุณาระบุ rules เป็น array' });

  const upsert = db.prepare(
    `INSERT INTO borrow_rules (member_type, max_loans, loan_days, renew_days, max_renews, fine_per_day)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(member_type) DO UPDATE SET
       max_loans = excluded.max_loans, loan_days = excluded.loan_days,
       renew_days = excluded.renew_days, max_renews = excluded.max_renews,
       fine_per_day = excluded.fine_per_day`
  );

  for (const r of rules) {
    if (!RULE_FIELDS.every((f) => r[f] !== undefined) || !['student', 'teacher', 'general'].includes(r.member_type)) {
      return res.status(400).json({ error: 'รูปแบบกติกาไม่ถูกต้อง' });
    }
    const ints = ['max_loans', 'loan_days', 'renew_days', 'max_renews'].map((f) => parseInt(r[f]));
    if (ints.some((n) => isNaN(n) || n < 0 || n > 365)) {
      return res.status(400).json({ error: 'ค่าตัวเลขต้องอยู่ระหว่าง 0-365' });
    }
    const fine = Number(r.fine_per_day);
    if (isNaN(fine) || fine < 0 || fine > 10000) {
      return res.status(400).json({ error: 'อัตราค่าปรับไม่ถูกต้อง' });
    }
    upsert.run(r.member_type, ints[0], ints[1], ints[2], ints[3], fine);
  }

  audit(req.user, 'settings.update_rules', 'borrow_rules', 0, `${rules.length} rules`);
  res.json({ rules: db.prepare('SELECT * FROM borrow_rules ORDER BY member_type').all() });
});

export default router;
