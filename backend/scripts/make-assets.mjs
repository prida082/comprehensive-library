// Generates demo assets without external tools:
//  - SVG cover images        → uploads/covers/book-N.svg
//  - Sample PDFs (hand-built)→ uploads/media/sample-*.pdf
//  - Sample EPUBs (hand-built ZIP) → uploads/media/sample-*.epub
//  - Sample WAV audiobooks   → uploads/media/sample-*.wav
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS } from './seed-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// UPLOAD_DIR can be overridden (the Electron app points this at the user data dir).
const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, '..', 'uploads');
const COVERS_DIR = path.join(UPLOAD_DIR, 'covers');
const MEDIA_DIR = path.join(UPLOAD_DIR, 'media');
for (const d of [COVERS_DIR, MEDIA_DIR]) fs.mkdirSync(d, { recursive: true });

// ---------------------------------------------------------------- covers (SVG)
const PALETTES = [
  ['#1e3a8a', '#3b82f6'], ['#134e4a', '#14b8a6'], ['#7c2d12', '#f97316'],
  ['#4c1d95', '#a78bfa'], ['#7f1d1d', '#ef4444'], ['#065f46', '#34d399'],
  ['#1e293b', '#64748b'], ['#701a75', '#e879f9'], ['#92400e', '#fbbf24'],
  ['#0c4a6e', '#38bdf8'], ['#3f1d38', '#c084fc'], ['#713f12', '#d97706'],
];

function wrapText(text, maxChars, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
    else { if (cur) lines.push(cur); cur = w; }
    if (lines.length === maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function escapeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function coverSvg(book, index) {
  const [c1, c2] = PALETTES[index % PALETTES.length];
  const titleLines = wrapText(book.title, 22, 3);
  const author = book.author.length > 26 ? book.author.slice(0, 25) + '…' : book.author;
  const titleTspans = titleLines
    .map((l, i) => `<tspan x="40" dy="${i === 0 ? 0 : 36}">${escapeXml(l)}</tspan>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#g)"/>
  <circle cx="330" cy="90" r="130" fill="#ffffff" opacity="0.08"/>
  <circle cx="60" cy="520" r="160" fill="#ffffff" opacity="0.07"/>
  <rect x="0" y="0" width="14" height="600" fill="#000000" opacity="0.25"/>
  <text x="40" y="80" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#ffffff" opacity="0.85" letter-spacing="2">${escapeXml((book.category || 'GENERAL').toUpperCase())}</text>
  <line x1="40" y1="96" x2="120" y2="96" stroke="#ffffff" stroke-width="2" opacity="0.6"/>
  <text x="40" y="200" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" fill="#ffffff">
    ${titleTspans}
  </text>
  <text x="40" y="330" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="#ffffff" opacity="0.9">${escapeXml(author)}</text>
  <text x="40" y="560" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#ffffff" opacity="0.55">📚 Comprehensive Library · Demo Edition</text>
</svg>`;
}

// ---------------------------------------------------------------- minimal PDF writer
function buildPdf(title, pageCount, paragraphForPage) {
  const enc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  function wrap(text, maxChars) {
    const words = text.split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  const pageIds = [];
  for (let i = 0; i < pageCount; i++) pageIds.push(4 + 2 * i);

  const objs = [];
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  for (let i = 0; i < pageCount; i++) {
    const pid = 4 + 2 * i;
    const cid = 5 + 2 * i;
    objs[pid] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${cid} 0 R >>`;

    const ops = [];
    // header
    ops.push({ text: title, size: 15, y: 790, x: 60 });
    ops.push({ text: `Sample page ${i + 1} of ${pageCount} - demo content`, size: 10, y: 770, x: 60 });
    // body paragraphs
    const paragraphs = paragraphForPage(i);
    let y = 730;
    for (const p of paragraphs) {
      for (const line of wrap(p, 78)) {
        ops.push({ text: line, size: 11, y, x: 60 });
        y -= 18;
        if (y < 80) break;
      }
      y -= 10;
      if (y < 80) break;
    }
    // footer
    ops.push({ text: 'DEMO SAMPLE CONTENT - Comprehensive Library Management System', size: 8, y: 40, x: 60 });

    const stream = ops
      .map((o) => `BT /F1 ${o.size} Tf ${o.x} ${o.y} Td (${enc(o.text)}) Tj ET`)
      .join('\n');
    objs[cid] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`;
  }

  let out = '%PDF-1.4\n';
  const offsets = [0];
  for (let id = 1; id < objs.length; id++) {
    offsets[id] = Buffer.byteLength(out, 'latin1');
    out += `${id} 0 obj\n${objs[id]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(out, 'latin1');
  const count = objs.length;
  out += `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id++) out += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const LOREM = [
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.',
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.',
  'Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.',
  'Nemo enim ipsam voluptatem quia voluptas sit aspernatur aut odit aut fugit, sed quia consequuntur magni dolores eos qui ratione voluptatem sequi nesciunt, neque porro quisquam est qui dolorem ipsum.',
  'At vero eos et accusamus et iusto odio dignissimos ducimus qui blanditiis praesentium voluptatum deleniti atque corrupti quos dolores et quas molestias excepturi sint occaecati cupiditate non provident.',
  'Itaque earum rerum hic tenetur a sapiente delectus, ut aut reiciendis voluptatibus maiores alias consequatur aut perferendis doloribus asperiores repellat. Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
];

// ---------------------------------------------------------------- minimal EPUB writer (ZIP with stored entries)
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zipStore(entries) {
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(0, 8);      // method: stored
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x0021, 12); // DOS date 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.data.length, 18);
    local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, nameBuf, e.data);

    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(0, 10);
    cen.writeUInt16LE(0, 12);
    cen.writeUInt16LE(0x0021, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(e.data.length, 20);
    cen.writeUInt32LE(e.data.length, 24);
    cen.writeUInt16LE(nameBuf.length, 28);
    cen.writeUInt32LE(offset, 42);
    central.push(cen, nameBuf);

    offset += 30 + nameBuf.length + e.data.length;
  }
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, cdBuf, eocd]);
}

function buildEpub(title, author, chapters) {
  const esc = escapeXml;
  const xhtml = (titleText, body) =>
    `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${esc(titleText)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>${body}</body>
</html>`;

  const files = [];
  files.push({ name: 'mimetype', data: Buffer.from('application/epub+zip', 'utf8') });
  files.push({
    name: 'META-INF/container.xml',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`,
      'utf8'
    ),
  });

  const manifestItems = files.length; // id offset
  const manifests = chapters
    .map((_, i) => `<item id="ch${i + 1}" href="ch${i + 1}.xhtml" media-type="application/xhtml+xml"/>`)
    .join('\n    ');
  const spine = chapters.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join('\n    ');

  files.push({
    name: 'OEBPS/content.opf',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:title>${esc(title)}</dc:title>
    <dc:creator opf:role="aut">${esc(author)}</dc:creator>
    <dc:language>en</dc:language>
    <dc:identifier id="bookid">urn:uuid:demo-${Date.now().toString(36)}</dc:identifier>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    <item id="css" href="style.css" media-type="text/css"/>
    ${manifests}
  </manifest>
  <spine toc="ncx">
    ${spine}
  </spine>
</package>`,
      'utf8'
    ),
  });

  files.push({
    name: 'OEBPS/toc.ncx',
    data: Buffer.from(
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head><meta name="dtb:uid" content="urn:uuid:demo-${Date.now().toString(36)}"/></head>
  <docTitle><text>${esc(title)}</text></docTitle>
  <navMap>
    ${chapters
      .map(
        (c, i) => `<navPoint id="nav${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${esc(c.title)}</text></navLabel>
      <content src="ch${i + 1}.xhtml"/>
    </navPoint>`
      )
      .join('\n    ')}
  </navMap>
</ncx>`,
      'utf8'
    ),
  });

  files.push({
    name: 'OEBPS/style.css',
    data: Buffer.from(
      `body { font-family: Georgia, serif; margin: 1.5em; line-height: 1.7; color: #1a1a1a; }
h1 { font-size: 1.6em; border-bottom: 2px solid #999; padding-bottom: 0.3em; }
h2 { font-size: 1.2em; color: #444; }
p { text-align: justify; margin: 0.8em 0; }`,
      'utf8'
    ),
  });

  chapters.forEach((c, i) => {
    const body = `<h1>${esc(c.title)}</h1>` + c.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('\n');
    files.push({ name: `OEBPS/ch${i + 1}.xhtml`, data: Buffer.from(xhtml(c.title, body), 'utf8') });
  });

  return zipStore(files);
}

// ---------------------------------------------------------------- WAV generator
function buildWav(freqs, noteDur = 0.45, sampleRate = 22050) {
  const totalSamples = Math.round(freqs.length * noteDur * sampleRate);
  const data = Buffer.alloc(totalSamples * 2);
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const noteIdx = Math.min(freqs.length - 1, Math.floor(t / noteDur));
    const localT = t - noteIdx * noteDur;
    const attack = Math.min(1, localT / 0.04);
    const release = Math.min(1, (noteDur - localT) / 0.1);
    const env = Math.max(0, attack * release);
    const freq = freqs[noteIdx];
    const v = Math.sin(2 * Math.PI * freq * t) * 0.45 * env
      + Math.sin(2 * Math.PI * freq * 2 * t) * 0.12 * env;
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);  // PCM
  header.writeUInt16LE(1, 22);  // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const SCALE = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88, 523.25]; // C4..C5
const MELODY_1 = [0, 2, 4, 4, 6, 4, 2, 0, 1, 3, 5, 5, 4, 2, 1, 0].map((i) => SCALE[i]);
const MELODY_2 = [7, 6, 4, 5, 3, 2, 4, 0, 7, 6, 4, 5, 3, 2, 1, 0, 4, 4, 2, 2].map((i) => SCALE[i]);

// ---------------------------------------------------------------- main
const books = BOOKS;
console.log('🎨 Generating covers...');
books.forEach((book, i) => {
  const file = path.join(COVERS_DIR, `book-${i + 1}.svg`);
  fs.writeFileSync(file, coverSvg(book, i), 'utf8');
});
console.log(`   ✓ ${books.length} covers → uploads/covers/`);

console.log('📄 Generating sample PDFs...');
fs.writeFileSync(
  path.join(MEDIA_DIR, 'sample-library-science.pdf'),
  buildPdf(books[0].title, 6, (page) => [LOREM[page % LOREM.length], LOREM[(page + 1) % LOREM.length], LOREM[(page + 2) % LOREM.length]])
);
fs.writeFileSync(
  path.join(MEDIA_DIR, 'sample-data-structures.pdf'),
  buildPdf(books[1].title, 8, (page) => [LOREM[(page + 3) % LOREM.length], LOREM[(page + 4) % LOREM.length], LOREM[page % LOREM.length]])
);
console.log('   ✓ 2 PDFs → uploads/media/');

console.log('📕 Generating sample EPUBs...');
fs.writeFileSync(
  path.join(MEDIA_DIR, 'sample-digital-preservation.epub'),
  buildEpub(books[2].title, books[2].author, [1, 2, 3, 4, 5].map((n) => ({
    title: `Chapter ${n}: Digital Preservation Basics`,
    paragraphs: [LOREM[n % LOREM.length], LOREM[(n + 1) % LOREM.length], LOREM[(n + 2) % LOREM.length]],
  })))
);
fs.writeFileSync(
  path.join(MEDIA_DIR, 'sample-astronomy.epub'),
  buildEpub(books[5].title, books[5].author, [1, 2, 3, 4].map((n) => ({
    title: `Chapter ${n}: Looking at the Night Sky`,
    paragraphs: [LOREM[(n + 2) % LOREM.length], LOREM[n % LOREM.length], LOREM[(n + 3) % LOREM.length]],
  })))
);
console.log('   ✓ 2 EPUBs → uploads/media/');

console.log('🔊 Generating sample audiobooks...');
fs.writeFileSync(path.join(MEDIA_DIR, 'sample-audiobook-1.wav'), buildWav(MELODY_1));
fs.writeFileSync(path.join(MEDIA_DIR, 'sample-audiobook-2.wav'), buildWav(MELODY_2, 0.5));
console.log('   ✓ 2 WAV files → uploads/media/');

console.log('✅ Assets generated. Run `npm run seed` next to populate the database.');
