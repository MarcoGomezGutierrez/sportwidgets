// Minimal PNG writer without dependencies: paints rectangles and saves an RGBA image. Used for the pictures of the install guide.
const zlib = require('zlib');
const MARK = 'sportwidgets-placeholder'; // text chunk that identifies a screenshot that is still missing
const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 });
const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}
// rects: [{x,y,w,h,c:'#rrggbb'}] in logical pixels. radius: rounded transparent corners.
function rectsToPng(width, height, rects, { scale = 1, radius = 0, placeholder = false } = {}) {
  const W = width * scale, H = height * scale, px = Buffer.alloc(W * H * 4);
  for (const r of rects) {
    const n = parseInt(r.c.slice(1), 16);
    const x0 = Math.max(0, r.x * scale), x1 = Math.min(W, (r.x + r.w) * scale), y1 = Math.min(H, (r.y + r.h) * scale);
    for (let y = Math.max(0, r.y * scale); y < y1; y++) for (let x = x0; x < x1; x++) px.writeUInt32BE(((n << 8) | 255) >>> 0, (y * W + x) * 4);
  }
  const R = radius * scale;
  for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) if ((R - x - 0.5) ** 2 + (R - y - 0.5) ** 2 > R * R)
    for (const [a, b] of [[x, y], [W - 1 - x, y], [x, H - 1 - y], [W - 1 - x, H - 1 - y]]) px[(b * W + a) * 4 + 3] = 0;
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) px.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
  const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head),
    ...(placeholder ? [chunk('tEXt', Buffer.from('Comment\0' + MARK, 'latin1'))] : []),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
const isPlaceholder = buf => buf.includes(MARK);
module.exports = { rectsToPng, isPlaceholder };
