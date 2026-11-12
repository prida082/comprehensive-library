import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { db, now, UPLOAD_DIR } from '../db.js';
import { authenticate } from '../auth.js';

const router = Router();

const CONTENT_TYPES = {
  pdf: 'application/pdf',
  epub: 'application/epub+zip',
  audio: 'audio/mpeg',
};

function extContentType(filePath, format) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.ogg') return 'audio/ogg';
  return CONTENT_TYPES[format] || 'application/octet-stream';
}

/**
 * Token-gated media streaming (DRM baseline).
 * Files are never exposed on a static path; every request — including Range
 * requests from <audio>/<video>/PDF.js — must carry a valid JWT and the caller
 * must hold an ACTIVE digital loan for the file (staff can preview anything).
 * An optional cosmetic filename may follow the path (e.g. /stream/book.epub)
 * so client libraries can detect the file type — it is ignored by the server.
 *
 * Files up to BUFFER_LIMIT are served from memory buffers: streamed responses
 * (createReadStream.pipe) don't traverse some Android-emulator NATs reliably,
 * while buffered responses do. Larger files keep Range streaming.
 */
const BUFFER_LIMIT = 25 * 1024 * 1024;

const serveStream = (req, res) => {
  const file = db.prepare('SELECT * FROM ebook_files WHERE id = ?').get(req.params.id);
  if (!file) return res.status(404).json({ error: 'ไม่พบไฟล์สื่อนี้' });

  if (!['librarian', 'admin'].includes(req.user.role)) {
    const loan = db
      .prepare('SELECT id FROM digital_loans WHERE ebook_file_id = ? AND user_id = ? AND active = 1 AND expires_at > ?')
      .get(file.id, req.user.id, now());
    if (!loan) {
      return res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงไฟล์นี้ (ต้องยืมสื่อดิจิทัลก่อน)' });
    }
  }

  const abs = path.join(UPLOAD_DIR, file.file_path);
  if (!fs.existsSync(abs)) return res.status(404).json({ error: 'ไฟล์หายไปจากพื้นที่จัดเก็บ' });

  const stat = fs.statSync(abs);
  const contentType = extContentType(file.file_path, file.format);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // small files: one buffered response — no Accept-Ranges, so clients fetch whole
  if (stat.size <= BUFFER_LIMIT && !req.headers.range) {
    res.setHeader('Content-Type', contentType);
    return res.send(fs.readFileSync(abs));
  }

  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    let start = m && m[1] ? parseInt(m[1], 10) : 0;
    let end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
    if (isNaN(start) || start >= stat.size) {
      res.status(416).setHeader('Content-Range', `bytes */${stat.size}`);
      return res.end();
    }
    end = Math.min(end, stat.size - 1);
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    res.setHeader('Content-Length', end - start + 1);
    fs.createReadStream(abs, { start, end }).pipe(res);
  } else {
    res.setHeader('Content-Length', stat.size);
    fs.createReadStream(abs).pipe(res);
  }
};

router.get(['/:id/stream', '/:id/stream/:filename'], authenticate, serveStream);

export default router;
