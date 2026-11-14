import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import multer from 'multer';

import { COVERS_DIR, AVATARS_DIR } from './db.js';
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

app.listen(PORT, () => {
  console.log(`✅ Library API server running at http://localhost:${PORT}`);
});
