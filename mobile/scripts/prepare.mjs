// Copies the built frontend into mobile/www for Capacitor to package.
// Run `npm run build` in the frontend folder first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const mobile = path.resolve(scriptsDir, '..');
const repo = path.resolve(mobile, '..');

const dist = path.join(repo, 'frontend', 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('✗ frontend/dist ไม่พบ — รัน `npm run build` ในโฟลเดอร์ frontend ก่อน');
  process.exit(1);
}

const www = path.join(mobile, 'www');
fs.rmSync(www, { recursive: true, force: true });
fs.cpSync(dist, www, { recursive: true });
console.log('✓ prepared mobile/www (frontend dist)');
