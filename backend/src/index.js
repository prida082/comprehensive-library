import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import rateLimit from 'express-rate-limit';

import { db, now, COVERS_DIR, AVATARS_DIR } from './db.js';

// ---------- insecure-default guard ----------
// The fallback secret keeps dev frictionless, but boot must be loud about it.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'dev_secret_change_me') {
  console.warn(
    '\n⚠️  ============================================================\n' +
    '⚠️  JWT_SECRET ยังไม่ได้ตั้ง (ใช้ค่าเริ่มต้นสำหรับ dev)\n' +
    '⚠️  ก่อนใช้งานจริง: คัดลอก backend/.env.example → backend/.env\n' +
    '⚠️  แล้วตั้ง JWT_SECRET เป็นค่าสุ่มยาว ≥ 32 ตัวอักษร\n' +
    '⚠️  ============================================================\n'
  );
}
import authRoutes from './routes/auth.js';
import bookRoutes, { itemsRouter } from './routes/books.js';
import loanRoutes from './routes/loans.js';
import reservationRoutes from './routes/reservations.js';
import digitalRoutes from './routes/digital.js';
import fileRoutes from './routes/files.js';
import reportRoutes from './routes/reports.js';
import userRoutes from './routes/users.js';
import uploadRoutes from './routes/upload.js';
import settingsRoutes from './routes/settings.js';
import reviewRoutes from './routes/reviews.js';
import favoriteRoutes from './routes/favorites.js';
import notificationRoutes from './routes/notifications.js';
import challengeRoutes from './routes/challenges.js';
import recommendationRoutes from './routes/recommendations.js';
import branchRoutes from './routes/branches.js';
import roomRoutes from './routes/rooms.js';
import aiRoutes from './routes/ai.js';
import exportRoutes from './routes/export.js';

const app = express();
const PORT = parseInt(process.env.PORT || '5000');

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// covers/avatars are public (non-sensitive); media files are ONLY served via /api/files/:id/stream
// Files are served from memory buffers — express.static's streamed responses don't traverse
// some Android-emulator NATs reliably, while buffered responses do (buffered JSON works too).
const IMAGE_MIME = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
};
const serveBuffered = (root) => (req, res) => {
  const abs = path.join(root, path.basename(decodeURIComponent(req.path)));
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    return res.status(404).json({ error: 'ไม่พบไฟล์' });
  }
  res.set('Cache-Control', 'public, max-age=3600');
  res.type(IMAGE_MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream');
  res.send(fs.readFileSync(abs));
};
app.use('/covers', serveBuffered(COVERS_DIR));
app.use('/avatars', serveBuffered(AVATARS_DIR));

app.get('/api/health', (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// ---------- brute-force guards on credential endpoints ----------
// (skipped when RATE_LIMIT_OFF=1 — the integration test suite logs in repeatedly)
if (process.env.RATE_LIMIT_OFF !== '1') {
  const msg = (th) => ({ error: `พยายามบ่อยเกินไป กรุณารอ ${th} แล้วลองใหม่` });
  app.use('/api/auth/login', rateLimit({
    windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false,
    message: msg('15 นาที'),
  }));
  app.use('/api/auth/register', rateLimit({
    windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false,
    message: msg('1 ชั่วโมง'),
  }));
  app.use('/api/upload', rateLimit({
    windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false,
    message: msg('15 นาที'),
  }));
}

app.use('/api/auth', authRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/items', itemsRouter);
app.use('/api/loans', loanRoutes);
app.use('/api/reservations', reservationRoutes);
app.use('/api/digital', digitalRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/users', userRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api', reviewRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/challenges', challengeRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/export', exportRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'ไม่พบ endpoint นี้' }));

// production: serve the built frontend and fall back to index.html for SPA routes
// (BrowserRouter deep links like /profile). Enabled only when SERVE_DIST is set.
const DIST_DIR = process.env.SERVE_DIST && fs.existsSync(process.env.SERVE_DIST) ? path.resolve(process.env.SERVE_DIST) : null;
if (DIST_DIR) {
  app.use(express.static(DIST_DIR, { maxAge: '1h' }));
  app.get(/^(?!\/(api|covers|avatars)(\/|$)).*/, (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: `อัปโหลดไม่สำเร็จ: ${err.message}` });
  }
  console.error('[error]', err);
  res.status(err.status || 500).json({ error: err.message || 'เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์' });
});

// ---------- expiry sweep (runs at boot, then every 15 minutes) ----------
// Flips statuses that are otherwise only computed on read:
//   1. digital loans whose expires_at has passed        → active = 0
//   2. ready reservations past their pickup deadline    → cancelled, item released
//      and the next member in that book's queue is promoted
//   3. copies stuck in 'reserved' with no ready hold    → available (defensive)
function sweepExpiries() {
  try {
    // 1. expired digital loans
    const expiredDigital = db
      .prepare('SELECT id, user_id, ebook_file_id FROM digital_loans WHERE active = 1 AND expires_at <= ?')
      .all(now());
    for (const l of expiredDigital) {
      db.prepare('UPDATE digital_loans SET active = 0, returned_at = ? WHERE id = ?').run(now(), l.id);
      const title = db
        .prepare('SELECT b.title FROM ebook_files f JOIN books b ON b.id = f.book_id WHERE f.id = ?')
        .get(l.ebook_file_id)?.title || '';
      db.prepare(
        `INSERT INTO notifications (user_id, type, title, body, link, data, created_at)
         SELECT ?, 'digital_expired', ?, ?, '/shelf', ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = ? AND title = ?)`
      ).run(l.user_id, `dig-expired-${l.id}`, `สื่อดิจิทัล "${title}" หมดอายุแล้ว — ยืมใหม่ได้จากหน้ารายละเอียดหนังสือ`, JSON.stringify({ title }), now(), l.user_id, `dig-expired-${l.id}`);
    }

    // 2. expired ready reservations — release the held copy, promote the next in queue
    const expiredRes = db
      .prepare(
        `SELECT r.*, b.title AS book_title FROM reservations r
         JOIN books b ON b.id = r.book_id
         WHERE r.status = 'ready' AND r.expires_at <= ?`
      )
      .all(now());
    for (const r of expiredRes) {
      db.prepare("UPDATE reservations SET status = 'cancelled' WHERE id = ?").run(r.id);
      if (r.item_id) {
        db.prepare("UPDATE book_items SET status = 'available' WHERE id = ? AND status = 'reserved'").run(r.item_id);
      }
      db.prepare(
        `INSERT INTO notifications (user_id, type, title, body, link, data, created_at)
         SELECT ?, 'res_expired', ?, ?, '/shelf', ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = ? AND title = ?)`
      ).run(r.user_id, `res-expired-${r.id}`, `การจองหนังสือ "${r.book_title}" หมดเวลารับ — คิวของคุณถูกปล่อย`, JSON.stringify({ title: r.book_title }), now(), r.user_id, `res-expired-${r.id}`);

      if (r.item_id) {
        const next = db
          .prepare("SELECT * FROM reservations WHERE book_id = ? AND status = 'waiting' ORDER BY queued_at ASC, id ASC LIMIT 1")
          .get(r.book_id);
        if (next) {
          db.prepare("UPDATE book_items SET status = 'reserved' WHERE id = ?").run(r.item_id);
          const holdHours = parseInt(db.prepare('SELECT value FROM settings WHERE key = ?').get('reservation_hold_hours')?.value || '48');
          db.prepare("UPDATE reservations SET status = 'ready', item_id = ?, ready_at = ?, expires_at = ? WHERE id = ?")
            .run(r.item_id, now(), new Date(Date.now() + holdHours * 3600 * 1000).toISOString(), next.id);
          db.prepare(
            `INSERT INTO notifications (user_id, type, title, body, link, data, created_at)
             SELECT ?, 'res_ready', ?, ?, '/shelf', ?, ?
             WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE user_id = ? AND title = ?)`
          ).run(next.user_id, `res-ready-${next.id}`, `หนังสือ "${r.book_title}" ที่คุณจองพร้อมให้รับแล้ว — รับได้ภายใน ${holdHours} ชั่วโมง`, JSON.stringify({ title: r.book_title }), now(), next.user_id, `res-ready-${next.id}`);
        }
      }
    }

    // 3. defensive: copies marked 'reserved' with no ready hold behind them
    db.prepare(
      `UPDATE book_items SET status = 'available'
       WHERE status = 'reserved'
         AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.item_id = book_items.id AND r.status = 'ready')`
    ).run();

    if (expiredDigital.length || expiredRes.length) {
      console.log(`[sweep] expired: ${expiredDigital.length} digital loans, ${expiredRes.length} reservations`);
    }
  } catch (e) {
    console.error('[sweep] failed:', e.message);
  }
}
sweepExpiries();
setInterval(sweepExpiries, 15 * 60 * 1000);

app.listen(PORT, () => {
  console.log(`✅ Library API server running at http://localhost:${PORT}`);
});
