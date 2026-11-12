import path from 'node:path';
import express from 'express';
import cors from 'cors';
import multer from 'multer';

import { COVERS_DIR } from './db.js';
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

const app = express();
const PORT = parseInt(process.env.PORT || '5000');

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// covers are public (non-sensitive); media files are ONLY served via /api/files/:id/stream
app.use('/covers', express.static(COVERS_DIR, { maxAge: '1h' }));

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

app.use('/api', (req, res) => res.status(404).json({ error: 'ไม่พบ endpoint นี้' }));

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
