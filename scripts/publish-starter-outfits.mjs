// Publishes a small starter set through the *real* creator clothing endpoint.
// No DB writes, no seeded rows: the same POST the Outfit Studio uses.
//
// Usage:
//   MOCHI_API_URL=https://api.tonnam.online \
//   MOCHI_CREATOR_TOKEN=<creator bearer token> \
//   node scripts/publish-starter-outfits.mjs [--dry-run]
//
// Dry run prints the content hashes and skips all network calls. Re-running
// without --dry-run publishes another set; the API is the source of truth.

import { deflateSync } from 'node:zlib';

const SIZE = 1024;
const API = (process.env.MOCHI_API_URL || '').replace(/\/+$/, '');
const TOKEN = process.env.MOCHI_CREATOR_TOKEN || '';
const DRY_RUN = process.argv.includes('--dry-run');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function hex(color) {
  return [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
}

/** Paints one face rect of the garment layout with a simple pattern. */
function paintPattern(pixels, rect, pattern, base, accent) {
  const [br, bg, bb] = hex(base);
  const [ar, ag, ab] = hex(accent);
  for (let y = Math.floor(rect.y); y < Math.ceil(rect.y + rect.h); y++) {
    for (let x = Math.floor(rect.x); x < Math.ceil(rect.x + rect.w); x++) {
      if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) continue;
      const u = (x - rect.x) / rect.w;
      const v = (y - rect.y) / rect.h;
      const useAccent =
        pattern === 'stripes' ? Math.floor(v * 6) % 2 === 0 :
        pattern === 'checker' ? (Math.floor(u * 6) + Math.floor(v * 6)) % 2 === 0 :
        pattern === 'colorBlock' ? v >= 0.5 : false;
      const [r, g, b] = useAccent ? [ar, ag, ab] : [br, bg, bb];
      const o = (y * SIZE + x) * 4;
      pixels[o] = r; pixels[o + 1] = g; pixels[o + 2] = b; pixels[o + 3] = 255;
    }
  }
}

// Mirrors the face rectangles of clothingTemplate.ts for the starter set. The
// script only needs a plausible painted area; the server scan checks the PNG.
function faceRects() {
  const margin = 150;
  const row = (y, h, specs) => specs.map((i) => ({ x: margin + i * 108, y, w: 100, h }));
  return [
    ...row(margin, 170, [0, 1, 2, 3]),
    ...row(margin + 190, 140, [0, 1, 2, 3, 5, 6, 7, 8]),
    ...row(margin + 350, 140, [0, 1, 2, 3, 5, 6])
  ];
}

function encodePng(pixels) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0);
  ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    raw[y * (SIZE * 4 + 1)] = 0;
    Buffer.from(pixels.buffer, y * SIZE * 4, SIZE * 4).copy(raw, y * (SIZE * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const SET = [
  { slot: 'shirt', name: 'Starter Stripe Tee', pattern: 'stripes', base: '#2563eb', accent: '#f8fafc' },
  { slot: 'shirt', name: 'Starter Checker Tee', pattern: 'checker', base: '#334155', accent: '#e2e8f0' },
  { slot: 'pants', name: 'Starter Block Pants', pattern: 'colorBlock', base: '#1e3a5f', accent: '#94a3b8' }
];

async function main() {
  if (!DRY_RUN && (!API || !TOKEN)) {
    console.error('Set MOCHI_API_URL and MOCHI_CREATOR_TOKEN, or pass --dry-run.');
    process.exitCode = 1;
    return;
  }
  const published = [];
  for (const entry of SET) {
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    for (const rect of faceRects()) {
      paintPattern(pixels, rect, entry.pattern, entry.base, entry.accent);
    }
    const png = encodePng(pixels);
    if (DRY_RUN) {
      console.log(`${entry.name}: ${png.length} bytes, ready to publish`);
      continue;
    }
    const url = `${API}/api/v1/avatars/clothing?slot=${entry.slot}&name=${encodeURIComponent(entry.name)}&price=0`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png', Authorization: `Bearer ${TOKEN}` },
      body: png
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`${entry.name}: HTTP ${res.status} ${JSON.stringify(body)}`);
      process.exitCode = 1;
      continue;
    }
    published.push(`${entry.name}: ${body.assetId} (${body.scan?.verdict ?? 'unknown'})`);
  }
  for (const line of published) console.log(line);
}

void main();
