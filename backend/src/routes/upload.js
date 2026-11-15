import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import multer from 'multer';
import { db, now, COVERS_DIR, MEDIA_DIR, AVATARS_DIR, audit } from '../db.js';
import { authenticate, requireRole, publicUser } from '../auth.js';

const router = Router();
router.use(authenticate);

function makeStorage(dir) {
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, dir),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.bin';
      cb(null, `${Date.now().toString(36)}-${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  });
}

// ---------- magic-byte verification ----------
// multer's fileFilter only sees the filename — a renamed .exe can claim to be
// .pdf. After the upload lands on disk we sniff the leading bytes and reject
// anything whose signature doesn't match the claimed family.
const SIGNATURES = {
  png:  (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  jpg:  (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  gif:  (b) => b.subarray(0, 3).toString('ascii') === 'GIF',
  webp: (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP',
  pdf:  (b) => b.subarray(0, 5).toString('ascii') === '%PDF-',
  epub: (b) => b[0] === 0x50 && b[1] === 0x4b, // zip container
  mp3:  (b) => b.subarray(0, 3).toString('ascii') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0),
  wav:  (b) => b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WAVE',
  m4a:  (b) => b.subarray(4, 8).toString('ascii') === 'ftyp',
  ogg:  (b) => b.subarray(0, 4).toString('ascii') === 'OggS',
};

function fileHasValidSignature(absPath, kinds) {
  try {
    const fd = fs.openSync(absPath, 'r');
    const buf = Buffer.alloc(16);
    const read = fs.readSync(fd, buf, 0, 16, 0);
    fs.closeSync(fd);
    return read >= 4 && kinds.some((k) => SIGNATURES[k]?.(buf));
  } catch {
    return false;
  }
}

function rejectInvalidFile(req, res, kinds, message) {
  if (!req.file) return false;
  if (fileHasValidSignature(req.file.path, kinds)) return false;
  fs.unlink(req.file.path, () => {});
  res.status(400).json({ error: message });
  return true;
}

const IMAGE_KINDS = ['png', 'jpg', 'webp', 'gif'];

// ---------- cover images (raster only — SVG uploads are rejected for safety) ----------
const coverUpload = multer({
  storage: makeStorage(COVERS_DIR),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(png|jpe?g|webp|gif)$/i.test(file.originalname || '');
    if (!ok) return cb(new Error('รองรับเฉพาะไฟล์ภาพ .png .jpg .webp .gif'));
    cb(null, true);
  },
});

router.post('/cover', requireRole('librarian', 'admin'), (req, res) => {
  coverUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'อัปโหลดไม่สำเร็จ' });
    if (!req.file) return res.status(400).json({ error: 'กรุณาแนบไฟล์ภาพ (field: file)' });
    if (rejectInvalidFile(req, res, IMAGE_KINDS, 'ไฟล์นี้ไม่ใช่รูปภาพจริง (ตรวจจากเนื้อหาไฟล์)')) return;
    res.json({ path: `covers/${req.file.filename}` });
  });
});

// ---------- profile avatars (any signed-in user — SVG uploads are rejected for safety) ----------
const avatarUpload = multer({
  storage: makeStorage(AVATARS_DIR),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = /\.(png|jpe?g|webp|gif)$/i.test(file.originalname || '');
    if (!ok) return cb(new Error('รองรับเฉพาะไฟล์ภาพ .png .jpg .webp .gif'));
    cb(null, true);
  },
});

function removeAvatarFile(avatarPath) {
  if (!avatarPath) return;
  const abs = path.join(AVATARS_DIR, path.basename(avatarPath));
  if (fs.existsSync(abs)) fs.unlinkSync(abs);
}

function currentUserWithAvatar(id) {
  return publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id));
}

router.post('/avatar', (req, res) => {
  avatarUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'อัปโหลดไม่สำเร็จ' });
    if (!req.file) return res.status(400).json({ error: 'กรุณาแนบไฟล์ (field: file)' });
    if (rejectInvalidFile(req, res, IMAGE_KINDS, 'ไฟล์นี้ไม่ใช่รูปภาพจริง (ตรวจจากเนื้อหาไฟล์)')) return;

    removeAvatarFile(req.user.avatar_path);
    db.prepare('UPDATE users SET avatar_path = ? WHERE id = ?').run(`avatars/${req.file.filename}`, req.user.id);
    audit(req.user, 'user.avatar_upload', 'user', req.user.id, req.file.filename);

    res.json({ user: currentUserWithAvatar(req.user.id) });
  });
});

router.delete('/avatar', (req, res) => {
  removeAvatarFile(req.user.avatar_path);
  db.prepare('UPDATE users SET avatar_path = NULL WHERE id = ?').run(req.user.id);
  audit(req.user, 'user.avatar_remove', 'user', req.user.id, '');

  res.json({ user: currentUserWithAvatar(req.user.id) });
});

// ---------- media files (pdf / epub / audio) ----------
const MEDIA_EXTS = /\.(pdf|epub|mp3|wav|m4a|ogg)$/i;
const mediaUpload = multer({
  storage: makeStorage(MEDIA_DIR),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!MEDIA_EXTS.test(file.originalname || '')) {
      return cb(new Error('รองรับเฉพาะไฟล์ .pdf .epub .mp3 .wav .m4a .ogg'));
    }
    cb(null, true);
  },
});

router.post('/media', requireRole('librarian', 'admin'), (req, res) => {
  mediaUpload.single('file')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message || 'อัปโหลดไม่สำเร็จ' });
    if (!req.file) return res.status(400).json({ error: 'กรุณาแนบไฟล์ (field: file)' });
    if (rejectInvalidFile(req, res, ['pdf', 'epub', 'mp3', 'wav', 'm4a', 'ogg'], 'เนื้อหาไฟล์ไม่ตรงกับนามสกุล (pdf/epub/mp3/wav/m4a/ogg)')) return;

    const bookId = parseInt(req.body?.bookId);
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId);
    if (!book) return res.status(404).json({ error: 'ไม่พบหนังสือที่จะผูกไฟล์' });

    const ext = path.extname(req.file.originalname).toLowerCase();
    const format = ['.pdf'].includes(ext) ? 'pdf' : ['.epub'].includes(ext) ? 'epub' : 'audio';
    const size = fs.statSync(req.file.path).size;

    const info = db
      .prepare(
        'INSERT INTO ebook_files (book_id, file_path, original_name, format, size_bytes, pages, duration_seconds, created_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)'
      )
      .run(book.id, `media/${req.file.filename}`, req.file.originalname, format, size, now());

    audit(req.user, 'media.upload', 'ebook_file', info.lastInsertRowid, `${book.title} (${format})`);
    res.status(201).json(
      db.prepare('SELECT id, book_id, original_name, format, size_bytes FROM ebook_files WHERE id = ?').get(info.lastInsertRowid)
    );
  });
});

// ---------- delete media ----------
router.delete('/media/:id', requireRole('librarian', 'admin'), (req, res) => {
  const file = db.prepare('SELECT * FROM ebook_files WHERE id = ?').get(req.params.id);
  if (!file) return res.status(404).json({ error: 'ไม่พบไฟล์' });
  const inUse = db.prepare('SELECT COUNT(*) AS c FROM digital_loans WHERE ebook_file_id = ? AND active = 1').get(file.id).c;
  if (inUse > 0) return res.status(409).json({ error: 'มีผู้ยืมสื่อนี้อยู่ ไม่สามารถลบได้ตอนนี้' });

  db.prepare('DELETE FROM ebook_files WHERE id = ?').run(file.id);
  const abs = path.join(MEDIA_DIR, path.basename(file.file_path));
  if (fs.existsSync(abs)) fs.unlinkSync(abs);

  audit(req.user, 'media.delete', 'ebook_file', file.id, file.original_name);
  res.json({ ok: true });
});

export default router;
