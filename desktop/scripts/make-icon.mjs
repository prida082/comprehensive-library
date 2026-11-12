// Generates build/icon.png + build/icon.ico without external image tools.
// 256×256 rounded square, blue gradient, white open-book glyph.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const SIZE = Math.max(64, parseInt(process.argv[2], 10) || 256);
const OUT_DIR = process.argv[3] ? path.resolve(process.argv[3]) : path.resolve(scriptsDir, '..', 'build');
fs.mkdirSync(OUT_DIR, { recursive: true });

// drawing coordinates are in a 256-unit space, scaled to the requested size
const k = SIZE / 256;
const sc = (v) => Math.round(v * k);
const RADIUS = sc(52);

// ---------- pixel drawing ----------
const px = Buffer.alloc(SIZE * SIZE * 4); // RGBA

const lerp = (a, b, t) => Math.round(a + (b - a) * t);

function set(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const i = (y * SIZE + x) * 4;
  px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
}

function fillRect(x0, y0, x1, y1, r, g, b, a = 255) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, r, g, b, a);
}

// background: rounded square with diagonal gradient #1e40af → #3b82f6
const C1 = [30, 64, 175];
const C2 = [59, 130, 246];
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    // rounded-corner mask
    const cx = Math.min(Math.max(x, RADIUS), SIZE - RADIUS);
    const cy = Math.min(Math.max(y, RADIUS), SIZE - RADIUS);
    const outside = (x - cx) ** 2 + (y - cy) ** 2 > RADIUS ** 2;
    if (outside) { set(x, y, 0, 0, 0, 0); continue; }
    const t = (x + y) / (2 * (SIZE - 1));
    set(x, y, lerp(C1[0], C2[0], t), lerp(C1[1], C2[1], t), lerp(C1[2], C2[2], t));
  }
}

// open book glyph (white pages, translucent page lines)
const W = 255, LINE = [30, 64, 175];
fillRect(sc(124), sc(80), sc(132), sc(176), W, W, W);           // spine
fillRect(sc(58), sc(86), sc(124), sc(170), W, W, W);            // left page
fillRect(sc(132), sc(86), sc(198), sc(170), W, W, W);           // right page
fillRect(sc(54), sc(172), sc(202), sc(180), W, W, W);           // base / cover edge
for (const y of [104, 122, 140]) {        // text lines on both pages
  fillRect(sc(68), sc(y), sc(114), sc(y + 5), LINE[0], LINE[1], LINE[2], 110);
  fillRect(sc(142), sc(y), sc(188), sc(y + 5), LINE[0], LINE[1], LINE[2], 110);
}

// ---------- PNG encode (colortype 6 = RGBA, filter 0) ----------
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0; // filter: none
  px.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;  // bit depth
ihdr[9] = 6;  // color type RGBA
ihdr[12] = 0; // no interlace

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

// ---------- ICO wrapper (single 256×256 PNG-compressed entry, Vista+) ----------
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(1, 4); // image count

const entry = Buffer.alloc(16);
entry[0] = 0; // width 0 = 256
entry[1] = 0; // height 0 = 256
entry[2] = 0; // palette
entry[3] = 0; // reserved
entry.writeUInt16LE(1, 4);  // planes
entry.writeUInt16LE(32, 6); // bpp
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(22, 12); // data offset (6 + 16)

fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), png);
if (SIZE === 256) {
  // ICO format only supports up to 256×256 — skip it for other sizes (e.g. 1024 asset source)
  fs.writeFileSync(path.join(OUT_DIR, 'icon.ico'), Buffer.concat([header, entry, png]));
}
console.log(`✓ ${OUT_DIR}/icon.png (${SIZE}×${SIZE}, ${png.length} B)${SIZE === 256 ? ' + icon.ico' : ''}`);
