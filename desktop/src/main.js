// Comprehensive Library — Electron main process.
// Wraps the existing Express backend + built frontend in a desktop window.
// All mutable data (SQLite db, uploads) lives in the per-user app data dir,
// so it survives app updates and works from Program Files.
import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import net from 'node:net';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let mainWindow = null;

function log(userData, message) {
  const line = `[${new Date().toISOString()}] ${message}`;
  console.log(line);
  try {
    fs.appendFileSync(path.join(userData, 'server.log'), line + '\n');
  } catch {
    /* logging is best-effort */
  }
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    // bind without host (0.0.0.0) — a 127.0.0.1 probe can falsely succeed on
    // Windows when another process already holds the wildcard binding.
    srv.listen(port, () => srv.close(() => resolve(true)));
  });
}

/** Preferred port 5000; if busy, ask the OS for a free one. */
async function pickPort() {
  const preferred = parseInt(process.env.DESKTOP_PORT || '5000');
  if (await isPortFree(preferred)) return preferred;
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function ensureJwtSecret(userData) {
  const secretPath = path.join(userData, 'secret.key');
  let secret = fs.existsSync(secretPath) ? fs.readFileSync(secretPath, 'utf8').trim() : '';
  if (!secret) {
    secret = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(secretPath, secret, { mode: 0o600 });
  }
  return secret;
}

async function start() {
  const userData = app.getPath('userData');
  const dataDir = path.join(userData, 'data');
  const uploadsDir = path.join(userData, 'uploads');
  for (const dir of [dataDir, uploadsDir]) fs.mkdirSync(dir, { recursive: true });

  const port = await pickPort();
  process.env.PORT = String(port);
  process.env.DB_PATH = path.join(dataDir, 'library.db');
  process.env.UPLOAD_DIR = uploadsDir;
  process.env.JWT_SECRET = ensureJwtSecret(userData);
  // app/** is asar-unpacked — serve the real directory on disk, not inside the archive
  process.env.SERVE_DIST = path
    .join(__dirname, '..', 'app', 'dist')
    .replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);

  log(userData, `starting on port ${port} · data: ${userData} · dist exists=${fs.existsSync(process.env.SERVE_DIST)}`);

  // First run (empty users table): generate demo assets + seed demo data.
  // seed.mjs wipes all tables first, so this can never run on an existing database.
  const { db } = await import('../app/backend/src/db.js');
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    log(userData, 'empty database — generating demo assets & seed data');
    await import('../app/backend/scripts/make-assets.mjs');
    await import('../app/backend/scripts/seed.mjs');
  }

  // index.js listens on process.env.PORT during import.
  await import('../app/backend/src/index.js');
  log(userData, `server ready at http://127.0.0.1:${port}`);

  await app.whenReady();

  const createWindow = () => {
    mainWindow = new BrowserWindow({
      width: 1280,
      height: 800,
      minWidth: 960,
      minHeight: 640,
      autoHideMenuBar: true,
      title: 'Comprehensive Library',
      icon: path.join(__dirname, '..', 'build', 'icon.ico'),
      webPreferences: { contextIsolation: true, sandbox: true },
    });
    mainWindow.removeMenu();
    mainWindow.loadURL(`http://127.0.0.1:${port}`);
    mainWindow.on('closed', () => (mainWindow = null));
  };

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('window-all-closed', () => app.quit());

  createWindow();
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  start().catch(async (err) => {
    console.error(err);
    try {
      fs.appendFileSync(path.join(app.getPath('userData'), 'server.log'), `[fatal] ${err.stack || err}\n`);
    } catch {
      /* ignore */
    }
    dialog.showErrorBox('Comprehensive Library', `เปิดแอปไม่สำเร็จ:\n${err.message}`);
    app.quit();
  });
}
