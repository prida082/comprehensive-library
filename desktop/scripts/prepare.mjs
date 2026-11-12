// Copies build inputs into desktop/app for electron-builder to package:
//   backend/src + backend/scripts  → app/backend/...
//   frontend/dist                  → app/dist
// Run `npm run build` in frontend first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const desktop = path.resolve(scriptsDir, '..');
const repo = path.resolve(desktop, '..');
const appDir = path.join(desktop, 'app');

const frontendDist = path.join(repo, 'frontend', 'dist');
if (!fs.existsSync(path.join(frontendDist, 'index.html'))) {
  console.error('✗ frontend/dist ไม่พบ — รัน `npm run build` ในโฟลเดอร์ frontend ก่อน');
  process.exit(1);
}

fs.rmSync(appDir, { recursive: true, force: true });
fs.cpSync(path.join(repo, 'backend', 'src'), path.join(appDir, 'backend', 'src'), { recursive: true });
fs.cpSync(path.join(repo, 'backend', 'scripts'), path.join(appDir, 'backend', 'scripts'), { recursive: true });
fs.cpSync(frontendDist, path.join(appDir, 'dist'), { recursive: true });

console.log('✓ prepared desktop/app (backend src + scripts, frontend dist)');
