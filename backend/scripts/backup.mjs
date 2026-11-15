// Backs up the library database to backend/backups/ using `VACUUM INTO`,
// which produces a consistent snapshot even while the server is running (WAL-safe).
//   node scripts/backup.mjs [--keep 14] [--with-uploads]
// Add to cron/Task Scheduler for automated backups; also copy uploads/ (or use
// --with-uploads) since media files live outside the database.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import '../src/env.js';
import { db, DB_PATH, UPLOAD_DIR } from '../src/db.js';

const args = process.argv.slice(2);
const keep = Math.max(1, parseInt(args.find((a) => a.startsWith('--keep'))?.split('=')[1] || args[args.indexOf('--keep') + 1]) || 14);
const withUploads = args.includes('--with-uploads');

const backupsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'backups');
fs.mkdirSync(backupsDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const dest = path.join(backupsDir, `library-${stamp}.db`);
db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
const size = fs.statSync(dest).size;
console.log(`✓ database snapshot → ${dest} (${(size / 1024 / 1024).toFixed(2)} MB)`);

if (withUploads) {
  const uploadsDest = path.join(backupsDir, `uploads-${stamp}`);
  fs.cpSync(UPLOAD_DIR, uploadsDest, { recursive: true });
  console.log(`✓ uploads copy      → ${uploadsDest}`);
}

// prune old snapshots (per family: db / uploads)
for (const prefix of ['library-', 'uploads-']) {
  const files = fs.readdirSync(backupsDir)
    .filter((f) => f.startsWith(prefix) && !f.endsWith('.lock'))
    .sort()
    .reverse();
  for (const f of files.slice(prefix === 'library-' ? keep : keep)) {
    fs.rmSync(path.join(backupsDir, f), { recursive: true, force: true });
    console.log(`  pruned old backup: ${f}`);
  }
}
console.log(`✓ done — keeping the ${keep} newest snapshots of each kind in backend/backups/`);
