import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.join(__dirname, '..');

export const DB_PATH = path.resolve(backendRoot, process.env.DB_PATH || './data/library.db');
export const UPLOAD_DIR = path.resolve(backendRoot, process.env.UPLOAD_DIR || './uploads');
export const COVERS_DIR = path.join(UPLOAD_DIR, 'covers');
export const MEDIA_DIR = path.join(UPLOAD_DIR, 'media');
export const AVATARS_DIR = path.join(UPLOAD_DIR, 'avatars');

for (const dir of [path.dirname(DB_PATH), COVERS_DIR, MEDIA_DIR, AVATARS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin','librarian','member')),
  member_type TEXT NOT NULL DEFAULT 'general' CHECK (member_type IN ('student','teacher','general')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  avatar_path TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS borrow_rules (
  member_type TEXT PRIMARY KEY,
  max_loans INTEGER NOT NULL,
  loan_days INTEGER NOT NULL,
  renew_days INTEGER NOT NULL,
  max_renews INTEGER NOT NULL,
  fine_per_day REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS books (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  isbn TEXT,
  publisher TEXT,
  pub_year INTEGER,
  ddc TEXT,
  category TEXT,
  language TEXT DEFAULT 'ไทย',
  description TEXT,
  cover_path TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS book_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  barcode TEXT UNIQUE NOT NULL,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','checked_out','reserved','maintenance','lost')),
  condition TEXT NOT NULL DEFAULT 'good',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ebook_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  file_path TEXT NOT NULL,
  original_name TEXT,
  format TEXT NOT NULL CHECK (format IN ('pdf','epub','audio')),
  size_bytes INTEGER DEFAULT 0,
  pages INTEGER,
  duration_seconds INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES book_items(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  borrowed_at TEXT NOT NULL,
  due_date TEXT NOT NULL,
  returned_at TEXT,
  renew_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','returned')),
  fine_amount REAL NOT NULL DEFAULT 0,
  fine_paid INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  loan_id INTEGER REFERENCES loans(id),
  amount REAL NOT NULL,
  method TEXT NOT NULL DEFAULT 'cash',
  paid_at TEXT NOT NULL,
  recorded_by INTEGER REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_id INTEGER REFERENCES book_items(id),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','ready','fulfilled','cancelled')),
  queued_at TEXT NOT NULL,
  ready_at TEXT,
  expires_at TEXT
);

CREATE TABLE IF NOT EXISTS digital_loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ebook_file_id INTEGER NOT NULL REFERENCES ebook_files(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  borrowed_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  returned_at TEXT
);

CREATE TABLE IF NOT EXISTS reading_progress (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ebook_file_id INTEGER NOT NULL REFERENCES ebook_files(id) ON DELETE CASCADE,
  position REAL DEFAULT 0,
  percent REAL DEFAULT 0,
  total REAL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, ebook_file_id)
);

CREATE TABLE IF NOT EXISTS reading_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  ebook_file_id INTEGER NOT NULL REFERENCES ebook_files(id) ON DELETE CASCADE,
  seconds INTEGER NOT NULL DEFAULT 0,
  occurred_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS highlights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ebook_file_id INTEGER NOT NULL REFERENCES ebook_files(id) ON DELETE CASCADE,
  page INTEGER,
  cfi TEXT,
  text TEXT NOT NULL,
  note TEXT,
  color TEXT DEFAULT 'yellow',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  actor_name TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS book_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (book_id, user_id)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, book_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  data TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_challenges (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  target INTEGER NOT NULL DEFAULT 12,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS branches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS item_transfers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES book_items(id) ON DELETE CASCADE,
  from_branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  to_branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  transferred_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  capacity INTEGER NOT NULL DEFAULT 4,
  description TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  purpose TEXT,
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','cancelled')),
  created_at TEXT NOT NULL
);
`);

// lightweight migration — CREATE TABLE IF NOT EXISTS won't add columns to an existing db
const userCols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
if (!userCols.includes('avatar_path')) {
  db.exec('ALTER TABLE users ADD COLUMN avatar_path TEXT');
}
const itemCols = db.prepare('PRAGMA table_info(book_items)').all().map((c) => c.name);
if (!itemCols.includes('branch_id')) {
  db.exec('ALTER TABLE book_items ADD COLUMN branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL');
}

// ---------- performance indexes (hot lookup paths) ----------
db.exec(`
CREATE INDEX IF NOT EXISTS idx_loans_user      ON loans (user_id, status);
CREATE INDEX IF NOT EXISTS idx_loans_item      ON loans (item_id);
CREATE INDEX IF NOT EXISTS idx_loans_due       ON loans (status, due_date);
CREATE INDEX IF NOT EXISTS idx_reservations_book ON reservations (book_id, status);
CREATE INDEX IF NOT EXISTS idx_digital_loans_user ON digital_loans (user_id, active);
CREATE INDEX IF NOT EXISTS idx_reviews_book    ON book_reviews (book_id);
CREATE INDEX IF NOT EXISTS idx_favorites_book  ON favorites (book_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications (user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_room_bookings_slot ON room_bookings (room_id, date);
CREATE INDEX IF NOT EXISTS idx_reading_progress_user ON reading_progress (user_id);
`);

// one active booking per room/date/start-time — DB-level guard against double
// booking (the handler is synchronous today, but this also protects future
// async validation paths). Legacy data with duplicates would fail index
// creation, so tolerate that with a warning instead of blocking boot.
try {
  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_room_bookings_active_slot
      ON room_bookings (room_id, date, start_time) WHERE status = 'booked'
  `);
} catch (e) {
  console.warn('[db] could not create unique booking index (duplicate legacy bookings?):', e.message);
}

// ---------- date/time helpers ----------
// Timestamps are stored as ISO 8601 UTC strings, but *calendar* dates (due dates,
// fine calculation) use the server's local date so they match what users see.
export const now = () => new Date().toISOString();

export function localDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const today = () => localDate();

export function daysFromToday(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

export function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 3600 * 1000).toISOString();
}

export function daysBetween(fromDateStr, toDateStr) {
  const from = new Date(`${fromDateStr}T00:00:00`).getTime();
  const to = new Date(`${toDateStr}T00:00:00`).getTime();
  return Math.round((to - from) / 86400000);
}

// ---------- settings ----------
export function getSetting(key, defaultValue) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : defaultValue;
}

export function setSetting(key, value) {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(value));
}

// ---------- audit log ----------
export function audit(user, action, entity, entityId, detail) {
  db.prepare(
    'INSERT INTO audit_logs (user_id, actor_name, action, entity, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(user?.id ?? null, user?.full_name ?? user?.username ?? 'system', action, entity, String(entityId ?? ''), detail ?? '', now());
}

// ---------- notifications ----------
/**
 * Inserts a notification. `title` is a stable machine key used for dedup — the
 * client renders `nt.{type}` from i18n (params in `data` JSON) and falls back to
 * `body` for unknown types. Passing the same (user, type, title, link) again is a no-op.
 */
export function notify(userId, type, title, body, link = null, data = null) {
  const dup = db
    .prepare('SELECT id FROM notifications WHERE user_id = ? AND type = ? AND title = ? AND link IS ?')
    .get(userId, type, title, link);
  if (dup) return;
  db.prepare(
    'INSERT INTO notifications (user_id, type, title, body, link, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(userId, type, title, body ?? '', link, data ? JSON.stringify(data) : null, now());
}
