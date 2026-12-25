// SHA-256 of an array of bytes (Scriptable has no crypto API). Returns lowercase hex.
// The installer uses it to be sure every file arrived complete and belongs to the same release.
const K = [], H0 = [];
(function () { // constants: fractional parts of the cube / square roots of the first primes
  const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
  for (let n = 2; K.length < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (!prime) continue;
    if (H0.length < 8) H0.push(frac(Math.sqrt(n)));
    K.push(frac(Math.cbrt(n)));
  }
})();
function sha256(bytes) {
  const len = bytes.length, total = ((len + 8) >> 6) * 16 + 16;
  const m = new Int32Array(total), w = new Int32Array(64), h = H0.slice();
  for (let i = 0; i < len; i++) m[i >> 2] |= (bytes[i] & 255) << (24 - (i % 4) * 8); // & 255: signed or unsigned bytes both work
  m[len >> 2] |= 0x80 << (24 - (len % 4) * 8);
  m[total - 2] = Math.floor(len / 536870912);
  m[total - 1] = len << 3;
  const rot = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < total; o += 16) {
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      if (i < 16) w[i] = m[o + i];
      else {
        const x = w[i - 15], y = w[i - 2];
        w[i] = (w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10))) | 0;
      }
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, i) => { h[i] = (h[i] + v) | 0; });
  }
  return h.map(v => (v >>> 0).toString(16).padStart(8, "0")).join("");
}
module.exports = { sha256 };
