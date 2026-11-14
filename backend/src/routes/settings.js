import { Router } from 'express';
import { db, now, audit, getSetting, setSetting } from '../db.js';
import { authenticate, requireRole } from '../auth.js';

const router = Router();
router.use(authenticate);

// numeric settings (validated 1-365)
const NUM_KEYS = ['digital_concurrent_limit', 'digital_loan_days', 'reservation_hold_hours'];
const NUM_DEFAULTS = { digital_concurrent_limit: 3, digital_loan_days: 14, reservation_hold_hours: 48 };
// string settings
const STR_KEYS = ['promptpay_id', 'promptpay_name', 'ai_enabled', 'ai_base_url', 'ai_model', 'ai_api_key'];
const STR_DEFAULTS = { promptpay_id: '', promptpay_name: '', ai_enabled: '0', ai_base_url: 'https://api.openai.com/v1', ai_model: 'gpt-4o-mini', ai_api_key: '' };
const STR_LIMITS = { promptpay_id: 30, promptpay_name: 100, ai_enabled: 1, ai_base_url: 200, ai_model: 100, ai_api_key: 200 };
const RULE_FIELDS = ['member_type', 'max_loans', 'loan_days', 'renew_days', 'max_renews', 'fine_per_day'];

function readSettings(includeSecret) {
  const settings = {};
  for (const key of NUM_KEYS) settings[key] = parseInt(getSetting(key, NUM_DEFAULTS[key])) || NUM_DEFAULTS[key];
  for (const key of STR_KEYS) {
    if (key === 'ai_api_key') {
      const val = getSetting(key, '') || '';
      settings.ai_api_key_set = !!val;
      if (includeSecret) settings.ai_api_key = val;
    } else {
      settings[key] = getSetting(key, STR_DEFAULTS[key]);
    }
  }
  return settings;
}

// ---------- read (any signed-in user; the register page uses the rules) ----------
router.get('/', (req, res) => {
  const isStaff = ['librarian', 'admin'].includes(req.user.role);
  res.json({ settings: readSettings(isStaff), rules: db.prepare('SELECT * FROM borrow_rules ORDER BY member_type').all() });
});

// ---------- update system settings (librarian+) ----------
router.put('/', requireRole('librarian', 'admin'), (req, res) => {
  const b = req.body || {};
  const changed = [];

  for (const key of NUM_KEYS) {
    if (b[key] === undefined) continue;
    const val = parseInt(b[key]);
    if (isNaN(val) || val < 1 || val > 365) {
      return res.status(400).json({ error: `ค่าของ ${key} ต้องเป็นตัวเลข 1-365` });
    }
    setSetting(key, val);
    changed.push(`${key}=${val}`);
  }

  for (const key of STR_KEYS) {
    if (b[key] === undefined) continue;
    if (key === 'ai_api_key' && String(b[key]) === '') continue; // empty = keep existing key
    const val = String(b[key]).slice(0, STR_LIMITS[key]);
    if (key === 'ai_base_url' && val && !/^https?:\/\//.test(val)) {
      return res.status(400).json({ error: 'AI Base URL ต้องขึ้นต้นด้วย http(s)://' });
    }
    setSetting(key, val);
    changed.push(`${key}=${key === 'ai_api_key' ? '***' : val}`);
  }

  if (changed.length) {
    audit(req.user, 'settings.update', 'settings', 0, changed.join(', '));
  }
  res.json({ settings: readSettings(true) });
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
