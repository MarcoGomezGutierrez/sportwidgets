// Runpet v2 hall of fame for Scriptable (iPhone): shows the pets saved by the RunPet script. Garmin compatible.
// GENERATED FILE: do not edit. Edit the files in widgets/runpet/ and run: node tools/build-runpet.js --hall
const __modules = {};
function __define(name, factory) {
  const module = { exports: {} };
  factory(module, (p) => __modules[p.replace(/^\.\//, "").replace(/\.js$/, "")]);
  __modules[name] = module.exports;
}
function require(p) { return __modules[p.replace(/^\.\//, "").replace(/\.js$/, "")]; }

// ===== creature-gen.js =====
__define("creature-gen", function (module, require) {
// Procedural creature generator (retro arcade, 32x32 grid, rectangles only). Used by runpet2.js; also tested in proto/.
// It answers: can unique creatures be built from a seed + stats, drawn as z-ordered body parts, with no stray pixels,
// and with a face for every state?
//
//   makeCreature(seed, stats, opts) -> {grid, palette, info}
//     seed:  any string (the future "pet seed")
//     stats: {strength, speed, endurance, agility, aqua, mind} each 0-1 (what the sports earned)
//     opts:  {level 0-1 (growth), mutation 0-1 (illness history), fatigue 0-1, state}
//     state: happy | worried | sick | critical | sleepy | dead | glory
//
// Design rules:
//  * The BIRTH genome comes only from the seed (body plan, palette, base eyes, ears, tail). It never changes.
//  * The stats only bend the genome (thicker limbs, longer legs, extra eyes...). Same seed = same family.
//  * Every trait uses its own random stream (seed + label), so adding a trait later does not change old pets.
//  * Parts are drawn on separate layers with a z value and composited back to front; each part draws its own
//    outline just before it is painted, so a part in front always covers the outline of the parts behind it.
const W = 32, H = 32, CX = 15.5, G = 30;

// ---------- seeded random streams ----------
function xmur3(str) { let h = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19 } return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^= h >>> 16) >>> 0 } }
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function stream(seed, label) {
  const f = mulberry32(xmur3(seed + '|' + label)());
  return { f, range: (a, b) => a + (b - a) * f(), int: (a, b) => a + Math.floor(f() * (b - a + 1)), chance: p => f() < p, pick: arr => arr[Math.floor(f() * arr.length)] };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- colors ----------
function hsl(h, s, l) { h = ((h % 360) + 360) % 360; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)) }; return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join('') }
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHex = c => '#' + c.map(x => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return toHex(A.map((x, i) => lerp(x, B[i], t))) };
const gray = h => { const [r, g, b] = rgb(h), y = 0.3 * r + 0.59 * g + 0.11 * b; return toHex([y, y, y]) };
function makePalette(hue, sat, light, accentHue) {
  return { m: hsl(hue, sat, light), l: hsl(hue, sat * 0.9, light + 0.17), d: hsl(hue, sat, light - 0.16), k: hsl(hue, 0.35, 0.1),
    b: hsl(hue + 8, sat * 0.5, 0.82), a: hsl(accentHue, 0.7, 0.55), A: hsl(accentHue, 0.7, 0.36),
    w: '#f4f4f4', e: '#14141c', c: '#7fd6ff', t: '#e8688a', G: '#ffd75e', H: '#ffd75e', g: '#c99a1a', s: '#9cc23c', y: '#d7ef8a',
    C: '#2f7fb5', S: '#7fae2f', Z: '#4d7a1f', Y: '#c4e86a', z: '#e8ecff' };
}
function stylePalette(P, state) {
  const out = Object.assign({}, P);
  if (state === 'sick') for (const k of ['m', 'l', 'd', 'b']) out[k] = mix(mix(P[k], '#ffffff', 0.14), '#b4cf5c', 0.3);
  if (state === 'sleepy') for (const k of ['m', 'l', 'd', 'b']) out[k] = mix(P[k], '#7f8fd0', 0.2);
  if (state === 'critical') for (const k of ['m', 'l', 'd', 'b', 'a', 'A']) out[k] = mix(gray(P[k]), '#8aa0c8', 0.28);
  if (state === 'dead') for (const k of ['m', 'l', 'd', 'b', 'a', 'A', 'k']) out[k] = mix(gray(P[k]), '#c8c8d8', 0.12);
  if (state === 'glory') { out.a = P.G; out.A = P.g; out.b = mix(P.b, '#fff3c4', 0.6) }
  return out;
}

// ---------- layers and drawing primitives ----------
const blank = () => Array.from({ length: H }, () => Array(W).fill('.'));
class Layer {
  constructor(name, z, o) { this.name = name; this.z = z; this.g = blank(); Object.assign(this, { outline: true, shade: true, clean: true }, o || {}) }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) this.g[y][x] = c }
  get(x, y) { return x >= 0 && x < W && y >= 0 && y < H ? this.g[y][x] : '.' }
  has(x, y) { return this.get(x, y) !== '.' }
  ell(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1.0) this.set(x, y, c) }
  rect(x0, y0, x1, y1, c) { for (let y = Math.round(y0); y <= Math.round(y1); y++) for (let x = Math.round(x0); x <= Math.round(x1); x++) this.set(x, y, c) }
  tri(p, c) { const [a, b, d] = p, minx = Math.floor(Math.min(a[0], b[0], d[0])), maxx = Math.ceil(Math.max(a[0], b[0], d[0])), miny = Math.floor(Math.min(a[1], b[1], d[1])), maxy = Math.ceil(Math.max(a[1], b[1], d[1]));
    const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
    for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) { const q = [x, y], d1 = s(q, a, b), d2 = s(q, b, d), d3 = s(q, d, a); if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) this.set(x, y, c) } }
  // thick polyline with width interpolated from w0 to w1 (limbs, tentacles, tails)
  stroke(pts, w0, w1, c) { if (pts.length < 2) return; let total = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l }
    const n = Math.max(2, Math.ceil(total / 0.3)); for (let k = 0; k <= n; k++) { let d = total * k / n, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++ } const u = seg[i] ? d / seg[i] : 0, x = lerp(pts[i][0], pts[i + 1][0], u), y = lerp(pts[i][1], pts[i + 1][1], u), r = Math.max(0.5, lerp(w0, w1, k / n) / 2);
      for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy++) for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx++) if ((xx - x) ** 2 + (yy - y) ** 2 <= r * r + 0.15) this.set(xx, yy, c) } }
  // copy the left half onto the right half (bilateral symmetry)
  mirror() { for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) { const c = this.g[y][x]; if (c !== '.') this.g[y][W - 1 - x] = c; else if (this.g[y][W - 1 - x] !== '.') this.g[y][x] = this.g[y][W - 1 - x] } }
  mask() { return this.g.map(r => r.map(c => c !== '.')) }
}
const bez = (p0, p1, p2, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]] });
// wavy limb: from anchor a along direction (dx,dy), with a sine wave across it
function wave(a, dx, dy, len, amp, cycles, n) { const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, px = -uy, py = ux; return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, o = amp * Math.sin(2 * Math.PI * cycles * t) * t; return [a[0] + ux * len * t + px * o, a[1] + uy * len * t + py * o] }) }

// ---------- birth genome (seed only) ----------
const PLANS = ['biped', 'biped', 'quad', 'multi', 'serpent', 'floater', 'wheeled', 'blob'];
const EARS = ['pointed', 'round', 'antenna', 'horns', 'none'];
const TAILS = ['none', 'short', 'long', 'fin'];
function birthGenome(seed) {
  const r = n => stream(seed, n);
  const plan = r('plan').pick(PLANS), body = r('body'), head = r('head'), col = r('color'), eyes = r('eyes'), feat = r('features');
  const hue = col.int(0, 15) * 22.5 + col.range(-6, 6);
  return {
    plan, hue, sat: col.range(0.45, 0.68), light: col.range(0.42, 0.54), accentHue: hue + col.pick([150, 180, 210, 120, 240]),
    bodyRx: body.range(4.6, 7.4), bodyRy: body.range(4.6, 7.2), legLen: body.range(4, 8), legCount: plan === 'multi' ? body.int(2, 3) : 1,
    mergedHead: plan === 'blob' || plan === 'serpent' && head.chance(0.5),
    headRx: head.range(3.8, 6.6), headRy: head.range(3.6, 5.8),
    baseEyes: eyes.pick([1, 2, 2, 2, 3]), eyeShape: eyes.int(0, 1),
    ears: feat.pick(EARS), tail: feat.pick(TAILS), wings: feat.chance(0.22), tentacleArms: feat.chance(0.25), spots: feat.chance(0.35), clawHands: feat.chance(0.5)
  };
}

// ---------- stats -> traits ----------
function traits(gn, st, o) {
  const s = Object.assign({ strength: 0, speed: 0, endurance: 0, agility: 0, aqua: 0, mind: 0 }, st);
  const grow = clamp(o.level == null ? 1 : o.level, 0, 1), sc = 0.58 + 0.42 * grow, mut = o.mutation || 0, fat = o.fatigue || 0;
  let bodyRx = gn.bodyRx * sc * (1 + 0.32 * s.strength - 0.24 * s.endurance + 0.06 * s.speed);
  let bodyRy = gn.bodyRy * sc * (1 + 0.18 * s.endurance - 0.08 * s.strength);
  let legLen = gn.legLen * sc * (1 + 0.45 * s.speed + 0.4 * s.endurance);
  let headRx = gn.headRx * sc * (1 + 0.14 * s.strength + 0.18 * s.mind - 0.08 * s.speed), headRy = gn.headRy * sc * (1 + 0.16 * s.mind);
  if (gn.plan === 'serpent') legLen = 2; if (gn.plan === 'blob') legLen = 2; if (gn.plan === 'floater') legLen = 7 + 3 * s.agility; if (gn.plan === 'wheeled') legLen = 4 + 2 * s.speed;
  const hornExtra = gn.ears === 'horns' || gn.ears === 'antenna' || gn.ears === 'pointed' ? 3 + 3 * Math.max(s.strength, s.speed, s.mind) : 1;
  const total = legLen + 2 * bodyRy - 2 + (gn.mergedHead ? 0 : 2 * headRy - 3) + hornExtra;
  const f = Math.min(1, 25 / total);
  const eyesExtra = (s.mind > 0.7 && gn.baseEyes < 3 ? 1 : 0) + Math.floor(mut * 4);
  return { s, grow, sc, mut, fat, f, bodyRx: Math.min(8.4, bodyRx * f), bodyRy: bodyRy * f, legLen: legLen * f, headRx: Math.min(7, headRx * f), headRy: headRy * f, hornExtra: hornExtra * f,
    legW: clamp(1.6 + 2.6 * s.strength * f + 0.8 * s.speed - 0.7 * s.endurance, 1.4, 4.2), armW: clamp(1.7 + 3.4 * s.strength - 0.5 * s.endurance, 1.5, 5),
    armLen: clamp((4.5 + 3 * s.strength + 2 * s.agility) * f * sc, 3, 8), eyes: Math.min(6, gn.baseEyes + eyesExtra), armPairs: gn.plan === 'multi' ? 2 : (gn.plan === 'serpent' || gn.plan === 'blob') && s.agility < 0.4 && !gn.tentacleArms ? 0 : 1 + (s.agility > 0.6 ? 1 : 0) + (mut > 0.5 ? 1 : 0),
    tentacleArms: gn.tentacleArms || s.aqua > 0.55 || mut > 0.7 };
}

// ---------- the creature ----------
// Builds the creature; if a long part (tail, wing, arm, horn) would touch the border, rebuilds it with shorter reach.
function makeCreature(seed, stats, opts) {
  let res;
  for (let k = 0; k < 10; k++) { res = build(seed, stats, opts, Math.pow(0.88, k)); if (fits(res.grid)) break }
  return res;
}
const FLOATING = new Set(['H', 'c', 'C', 'S', 'Z', 'Y', 'z']); // halo, sparkles, drops, slime and Zs may float; everything else must be one shape
function fits(g) { for (let y = 0; y < H; y++) for (const x of [0, W - 1]) if (g[y][x] !== '.' && !FLOATING.has(g[y][x])) return false; return g[0].every(c => c === '.' || FLOATING.has(c)) }

function build(seed, stats, opts, reach) {
  opts = opts || {};
  const gn = birthGenome(seed), T = traits(gn, stats || {}, opts), state = opts.state || 'happy', R = n => stream(seed, n), S = T.s;
  if (state === 'sleepy') T.fat = Math.max(T.fat, 0.8);
  const layers = [], add = (name, z, o) => { const L = new Layer(name, z, o); layers.push(L); return L };
  // vertical layout, bottom to top
  const droop = Math.round(T.fat * 2);
  const legTop = G - T.legLen, bodyCy = legTop - T.bodyRy + 2, headCy = gn.mergedHead ? bodyCy - 0.5 : bodyCy - T.bodyRy - T.headRy + 3 + droop;
  const hrx = gn.mergedHead ? T.bodyRx : T.headRx, hry = gn.mergedHead ? T.bodyRy : T.headRy, topY = headCy - hry;
  const body = add('body', 20), head = gn.mergedHead ? body : add('head', 40);

  // body
  body.ell(CX, bodyCy, T.bodyRx, T.bodyRy, 'm');
  if (gn.plan === 'serpent') { body.ell(CX, bodyCy + T.bodyRy * 0.7, T.bodyRx * (1 + 0.25 * reach), T.bodyRy * 0.55, 'm') }
  body.ell(CX, bodyCy + T.bodyRy * 0.35, T.bodyRx * 0.55, T.bodyRy * 0.55, 'b');
  if (S.speed > 0.45) for (let y = Math.round(bodyCy - T.bodyRy); y <= bodyCy + T.bodyRy; y++) for (let x = 0; x < W; x++) if (body.get(x, y) === 'm' && (x + y) % 6 === 0 && Math.abs(x - CX) > 1.5) body.set(x, y, 'a');
  if (gn.spots || T.mut > 0.35) { const r = R('spots'); for (let i = 0; i < 3 + Math.round(T.mut * 5); i++) { const x = Math.round(CX + r.range(-T.bodyRx * 0.7, T.bodyRx * 0.7)), y = Math.round(bodyCy + r.range(-T.bodyRy * 0.6, T.bodyRy * 0.5)); if (body.get(x, y) === 'm') { body.set(x, y, 'A'); body.set(x + 1, y, 'A'); body.set(x, y + 1, 'A') } } }

  // head
  if (!gn.mergedHead) { head.ell(CX, headCy, hrx, hry, 'm'); head.ell(CX, headCy + hry * 0.45, hrx * 0.6, hry * 0.45, 'b') }

  // ears / horns / antennae (behind the head)
  const eh = (2.5 + 4 * Math.max(S.speed, S.strength, S.mind) * T.f) * reach, ears = add('ears', 30);
  if (gn.ears === 'pointed') ears.tri([[CX - hrx * 0.9, headCy - hry * 0.2], [CX - hrx * 0.85, headCy - hry - eh], [CX - hrx * 0.1, headCy - hry * 0.85]], 'm');
  if (gn.ears === 'round') ears.ell(CX - hrx * 0.8, headCy - hry * 0.8, 2.2 + S.strength, 2.2 + S.strength, 'm');
  if (gn.ears === 'horns') ears.stroke(bez([CX - hrx * 0.5, headCy - hry * 0.7], [CX - hrx * 0.9, headCy - hry - eh * 0.6], [CX - hrx * 1.2, headCy - hry - eh * 0.9], 8), 2.6 + S.strength, 1, 'b');
  if (gn.ears === 'antenna') { const n = 1 + (S.mind > 0.6 ? 1 : 0); for (let i = 0; i < n; i++) { const x0 = CX - hrx * (0.35 + 0.35 * i); ears.stroke([[x0, headCy - hry + 1], [x0 - 1 - i, headCy - hry - eh]], 1.2, 1.2, 'm'); ears.ell(x0 - 1 - i, headCy - hry - eh - 0.5, 1.2, 1.2, 'a') } }
  if (gn.ears === 'none' && S.aqua > 0.4) ears.tri([[CX - 2.5, headCy - hry + 1], [CX, headCy - hry - 2.5 - 3 * S.aqua], [CX + 2.5, headCy - hry + 1]], 'a');
  ears.mirror();
  if (T.mut > 0.5 || S.strength > 0.8) { const sp = add('spikes', 31); for (let i = 0; i < 3; i++) sp.tri([[CX - 1 + i * 0, topY + 1], [CX, topY - 2 - i], [CX + 1, topY + 1]], 'A'); }

  // legs / lower body by plan (behind the body so the joints are clean)
  const reachMax = Math.min(12.5, T.bodyRx + 7);
  if (gn.plan === 'biped' || gn.plan === 'quad') {
    const legs = add('legs', 10), sep = Math.max(2.2, T.bodyRx * 0.52);
    legs.rect(CX - sep - T.legW / 2, legTop, CX - sep + T.legW / 2, G - 1, 'm'); legs.rect(CX - sep - T.legW / 2 - 1, G - 1, CX - sep + T.legW / 2 + 1, G, 'd'); legs.mirror();
    if (gn.plan === 'quad') { const back = add('legsBack', 5), s2 = T.bodyRx * 0.95; back.rect(CX - s2 - 1, legTop - 1, CX - s2 + 1, G - 2, 'm'); back.rect(CX - s2 - 2, G - 2, CX - s2 + 1, G - 1, 'd'); back.mirror() }
  } else if (gn.plan === 'multi') {
    const legs = add('legs', 5);
    for (let i = 0; i < gn.legCount + (T.mut > 0.5 ? 1 : 0); i++) { const y0 = bodyCy + T.bodyRy * (0.1 + 0.28 * i), out = Math.min(reachMax, T.bodyRx + (3 + 2.2 * i) * reach);
      legs.stroke(bez([CX - T.bodyRx * 0.8, y0], [CX - out - 1, y0 - 2 - i], [CX - out, G - 0.5]), 1.8, 1.4, 'm') }
    legs.mirror();
  } else if (gn.plan === 'floater') {
    const tent = add('tentacles', 5), n = 2 + Math.round(2 * S.agility) + (T.mut > 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) { const x0 = CX - T.bodyRx * 0.75 + i * (T.bodyRx * 0.75 / Math.max(1, n - 1)) * 1.0; tent.stroke(wave([x0, bodyCy + T.bodyRy - 1], 0.12 * (i - n / 2), 1, G - (bodyCy + T.bodyRy) , 1.6, 1.25, 18), 2.4, 1, 'm') }
    tent.mirror(); tent.stroke(wave([CX, bodyCy + T.bodyRy - 1], 0, 1, G - (bodyCy + T.bodyRy), 1.2, 1.5, 18), 2.4, 1, 'm');
  } else if (gn.plan === 'wheeled') {
    const wr = clamp(3 + 1.5 * S.strength + S.speed, 3, 5.2), wheels = add('wheels', 45, { shade: false }), x = Math.max(wr + 0.5, T.bodyRx * 0.62);
    wheels.ell(CX - x, G - wr + 0.5, wr, wr, 'k'); wheels.ell(CX - x, G - wr + 0.5, wr - 1.3, wr - 1.3, 'd'); wheels.ell(CX - x, G - wr + 0.5, 1.2, 1.2, 'l'); wheels.mirror();
  } else if (gn.plan === 'serpent') { /* the coil under the body is the lower part */ }
  else if (gn.plan === 'blob') { const feet = add('feet', 10); feet.ell(CX - T.bodyRx * 0.5, G - 1, 2.6, 1.6, 'd'); feet.mirror() }

  // arms (in front of the body)
  if (T.armPairs > 0) {
    const arms = add('arms', 50), sy = bodyCy - T.bodyRy * 0.35, sx = CX - T.bodyRx * 0.85;
    for (let i = 0; i < T.armPairs; i++) {
      const y0 = sy + i * Math.max(2, T.bodyRy * 0.5), L = T.armLen * (1 - 0.12 * i) * reach;
      if (T.tentacleArms) arms.stroke(wave([sx, y0], -1, 0.9 + 0.2 * i, L + 3, 2.2, 1.0 + 0.5 * i, 18), T.armW * 0.8, 1, 'm');
      else { arms.stroke(bez([sx, y0], [sx - L * 0.8, y0 + L * 0.2], [sx - L * 0.7, y0 + L * 0.95], 10), T.armW, Math.max(1.4, T.armW * 0.75), 'm'); arms.ell(sx - L * 0.7, y0 + L * 0.95, Math.max(1.2, T.armW * 0.5), Math.max(1.2, T.armW * 0.5), 'm');
        if (gn.clawHands || S.strength > 0.6) { arms.set(sx - L * 0.7 - 1, y0 + L * 0.95 + 2, 'w'); arms.set(sx - L * 0.7 + 1, y0 + L * 0.95 + 2, 'w') } }
    }
    arms.mirror();
  }

  // tail (behind everything)
  if (gn.tail !== 'none') {
    const tail = add('tail', 2), len = ((gn.tail === 'short' ? 4 : 8) + 4 * S.endurance) * reach, y0 = bodyCy + T.bodyRy * 0.55, x0 = CX + T.bodyRx * 0.5;
    tail.stroke(bez([x0, y0], [x0 + len * 0.9, y0 + 1], [x0 + len * 0.8, y0 - len * 0.6], 10), 3, 1.2, 'm');
    if (gn.tail === 'fin') tail.tri([[x0 + len * 0.8, y0 - len * 0.6 - 3], [x0 + len * 0.8 + 3, y0 - len * 0.6 + 1], [x0 + len * 0.5, y0 - len * 0.2]], 'a');
  }
  // wings
  if (gn.wings || S.speed > 0.8 && S.aqua < 0.3 && S.mind > 0.5) { const w = add('wings', 3), s = (6 + 4 * S.speed) * reach; w.tri([[CX - T.bodyRx * 0.7, bodyCy - T.bodyRy * 0.5], [CX - T.bodyRx - s, bodyCy - T.bodyRy - 3], [CX - T.bodyRx - 1, bodyCy + T.bodyRy * 0.1]], 'a'); w.mirror() }

  // ---------- face ----------
  const face = add('face', 60, { outline: false, shade: false, clean: false });
  drawFace(face, gn, T, state, hrx, hry, headCy, R('face'));
  // ---------- state decorations ----------
  const deco = add('deco', 70, { outline: false, shade: false, clean: false });
  if (state === 'glory') { deco.ell(CX, topY - 2.2, hrx * 0.8, 1.4, 'H'); deco.ell(CX, topY - 2.2, hrx * 0.8 - 1.4, 0.4, '.'); }
  if (state === 'critical') for (const [dx, dy] of [[-hrx - 2, -hry * 0.5], [hrx + 2, -hry * 0.2]]) { deco.set(CX + dx, headCy + dy, 'c'); deco.set(CX + dx, headCy + dy + 1, 'c') }

  // ---------- cleanup, shading, outline, composite ----------
  layers.forEach(L => { if (L.clean) fillHoles(L) });
  const removed = removeStragglers(layers.filter(l => l.clean), Math.round(CX), Math.round(bodyCy));
  layers.forEach(L => { if (L.shade) shade(L) });
  layers.sort((a, b) => a.z - b.z);
  const out = blank();
  for (const L of layers) {
    if (L.outline) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!L.has(x, y)) { if (L.has(x - 1, y) || L.has(x + 1, y) || L.has(x, y - 1) || L.has(x, y + 1)) out[y][x] = 'k' }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L.g[y][x] !== '.' && (L.name !== 'deco' || out[y][x] === '.')) out[y][x] = L.g[y][x];
  }
  if (state === 'glory') for (const [sx, sy] of [[3, 6], [28, 9], [4, 15], [27, 16], [5, 24], [26, 26]]) { // sparkles only where there is free space
    let free = true; for (let y = sy - 3; y <= sy + 3 && free; y++) for (let x = sx - 3; x <= sx + 3; x++) if (y >= 0 && x >= 0 && y < H && x < W && out[y][x] !== '.') { free = false; break }
    if (free) for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) out[sy + dy][sx + dx] = 'H' }
  // ---- state scenes: the worried drop goes last on the head; the sick floor and drops go behind the creature ----
  if (state === 'worried') dropOnHead(out, head, face);
  if (state === 'sick') sickScene(out, R('sick'), T.bodyRx, hrx, hry, headCy);
  if (state === 'sleepy') sleepZs(out, hrx, topY);
  return { grid: out, palette: stylePalette(makePalette(gn.hue, gn.sat, gn.light, gn.accentHue), state), removedPixels: removed,
    info: { plan: gn.plan, ears: gn.ears, tail: gn.tail, eyes: T.eyes, arms: T.armPairs, tentacleArms: T.tentacleArms, hue: Math.round(gn.hue) } };
}

// A sweat drop painted LAST, always inside the head silhouette near the top (never over the eyes).
const DROP = ['.C.', 'CcC', 'CcC', '.C.'];
function dropOnHead(out, head, face) {
  const near = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (face.has(x + i, y + j)) return true; return false };
  for (const strict of [true, false]) for (const k of [3, -3, 5, -5, 1, -1, 6, -6]) {
    const x0 = Math.round(CX + k * 0.5); let ty = -1; for (let y = 0; y < H; y++) if (head.has(x0, y)) { ty = y; break } if (ty < 0) continue;
    const y0 = ty + 1; let ok = true;
    DROP.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '.') return; const x = x0 - 1 + i, y = y0 + j; if (!head.has(x, y) || face.has(x, y) || (strict && near(x, y))) ok = false }));
    if (ok) { DROP.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '.') out[y0 + j][x0 - 1 + i] = ch })); return true }
  }
  return false;
}
// Sick: green slime puddle on the floor, plus sweat and snot drops flying around the face. Everything here is painted
// BEHIND the creature (only on empty cells), as if it had been drawn first.
function sickScene(out, r, bodyRx, hrx, hry, headCy) {
  const bg = blank(), prx = Math.min(15, bodyRx * 1.7 + 4);
  for (let x = Math.ceil(CX - prx); x <= Math.floor(CX + prx); x++) { if (x < 0 || x >= W) continue; const u = Math.abs(x - CX) / prx; if (u > 1) continue;
    const h = clamp(Math.round(5 * Math.pow(1 - u * u, 0.5) + (r.chance(0.35) ? 1 : 0) - (r.chance(0.3) ? 1 : 0)), 1, 5);
    for (let k = 0; k < h; k++) bg[H - 1 - k][x] = k === 0 ? 'Z' : (k === h - 1 && r.chance(0.5) ? 'Y' : 'S');
    if (h >= 3 && r.chance(0.35)) bg[H - 2][x] = 'Y' } // bubbles
  const free = (x, y) => { for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; if (out[yy][xx] !== '.' || bg[yy][xx] !== '.') return false } return x >= 0 && y >= 0 && x + 1 < W && y + 1 < H };
  for (let t = 0, n = 0; t < 200 && n < 8; t++) {
    const x = Math.round(CX - hrx - 7 + r.f() * (2 * hrx + 13)), y = Math.round(headCy - hry - 5 + r.f() * (2 * hry + 8));
    if (y > H - 6 || !free(x, y)) continue;
    const a = n % 2 ? ['S', 'S', 'S', 'Z'] : ['c', 'c', 'c', 'C']; bg[y][x] = a[0]; bg[y][x + 1] = a[1]; bg[y + 1][x] = a[2]; bg[y + 1][x + 1] = a[3]; n++ }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bg[y][x] !== '.' && out[y][x] === '.') out[y][x] = bg[y][x];
}
// Sleepy: Zzz floating up and to the side of the head, in free space only.
function sleepZs(out, hrx, topY) {
  const Z = { 3: ['zzz', '.z.', 'zzz'], 4: ['zzzz', '..z.', '.z..', 'zzzz'], 5: ['zzzzz', '...z.', '..z..', '.z...', 'zzzzz'] };
  const spot = (sz, cx, cy) => { for (let rad = 0; rad <= 7; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue; const x = Math.round(cx + dx), y = Math.round(cy + dy); if (x < 0 || y < 0 || x + sz + 1 > W || y + sz + 1 > H) continue;
      let ok = true; for (let j = -1; j <= sz; j++) for (let i = -1; i <= sz; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H && out[yy][xx] !== '.') ok = false } if (ok) return [x, y] } return null };
  const draw = (sz, p) => Z[sz].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === 'z') { out[p[1] + j][p[0] + i] = 'z'; if (out[p[1] + j + 1] && out[p[1] + j + 1][p[0] + i + 1] === '.') out[p[1] + j + 1][p[0] + i + 1] = 'C' } }));
  for (const side of [1, -1]) { let px = side > 0 ? CX + hrx + 1 : CX - hrx - 5, py = topY + 3, placed = 0;
    for (const sz of [4, 4, 5]) { const p = spot(sz, px, py - sz); if (!p) break; draw(sz, p); placed++; px = side > 0 ? p[0] + sz : p[0] - sz; py = p[1] - 1 }
    if (placed >= 2) return }
}

function drawFace(f, gn, T, state, hrx, hry, cy, r) {
  const n = T.eyes, big = n <= 2, s = clamp(Math.round(hrx * (big ? 0.42 : 0.3)), 2, 4), rowH = s + 2;
  const rows = n <= 2 ? [n] : n === 3 ? [1, 2] : n === 4 ? [2, 2] : n === 5 ? [2, 3] : [3, 3];
  const y0 = cy - hry * 0.3 - (rows.length - 1) * rowH * 0.5 + (T.fat > 0.5 ? 1 : 0);
  const spread = hrx * (n === 1 ? 0 : 0.62), eyeSpots = [];
  rows.forEach((cnt, ri) => { for (let i = 0; i < cnt; i++) { const x = CX + (cnt === 1 ? 0 : (i - (cnt - 1) / 2) * (2 * spread / Math.max(1, (cnt - 1)) * (cnt === 2 ? 1 : 0.7))); eyeSpots.push([x, y0 + ri * rowH]) } });
  const half = x => Math.round(x - s / 2 + 0.01);
  for (const [ex, ey] of eyeSpots) {
    const x = half(ex + 0.5), y = Math.round(ey - s / 2 + 0.5), left = ex < CX;
    const box = c => { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) f.set(x + i, y + j, c) };
    if (state === 'dead') { for (let i = 0; i < s; i++) { f.set(x + i, y + i, 'k'); f.set(x + s - 1 - i, y + i, 'k') } }
    else if (state === 'critical') { for (let i = 0; i < s; i++) f.set(x + i, y + Math.floor(s / 2), 'k'); for (let i = 0; i < s; i++) f.set(x + i, y + Math.floor(s / 2) + 1, 'd') }
    else if (state === 'glory') { box('G'); f.set(x, y + s - 1, 'k'); f.set(x + s - 1, y + s - 1, 'k'); for (let i = 1; i < s - 1; i++) f.set(x + i, y + s - 2, 'k'); f.set(x + Math.floor(s / 2), y, 'w') }
    else if (state === 'sleepy') { box('w'); f.set(x + Math.floor(s / 2), y + s - 1, 'e'); for (let j = 0; j <= s - 2; j++) for (let i = 0; i < s; i++) f.set(x + i, y + j, j === s - 2 ? 'k' : 'd'); if (s >= 3) for (let i = 0; i < s; i++) f.set(x + i, y + s, 'd') }
    else { box('w'); const px = x + (gn.eyeShape ? Math.floor(s / 2) : (left ? s - 2 : 0)), py = y + (state === 'sick' ? s - 2 : Math.max(0, s - 2));
      f.set(px, py, 'e'); f.set(px + (s > 2 ? 1 : 0), py, 'e'); f.set(px, py + (s > 2 && py + 1 < y + s ? 1 : 0), 'e'); if (s === 2) f.set(px + 1, py + 1, 'e');
      if (state === 'sick') { for (let i = 0; i < s; i++) f.set(x + i, y, 'd') }
      if (state === 'worried') { for (let i = 0; i < s; i++) f.set(x + i, y - 1 - (left ? (s - 1 - i) : i) * 0 - (i > s / 2 ? (left ? 0 : 1) : (left ? 1 : 0)), 'k') } }
  }
  // mouth below the lowest eye row
  const my = Math.round(Math.max(...eyeSpots.map(e => e[1])) + s / 2 + 2), mw = Math.max(2, Math.round(hrx * 0.45));
  if (my < cy + hry - 0.5) {
    if (state === 'happy' || state === 'glory') { for (let i = -mw; i <= mw; i++) f.set(CX + i + 0.5, my + (Math.abs(i) >= mw - 0 ? 0 : 1), 'k'); if (state === 'glory') for (let i = -mw + 2; i <= mw - 2; i++) f.set(CX + i + 0.5, my + 1, 'w') }
    else if (state === 'worried') { for (let i = -mw + 1; i <= mw - 1; i++) f.set(CX + i + 0.5, my + (i % 2 === 0 ? 0 : 1), 'k') }
    else if (state === 'sick') { for (let i = -mw; i <= mw; i++) f.set(CX + i + 0.5, my + ((i + mw) % 2), 'k'); f.set(CX + mw + 1.5, my + 1, 's');
      for (const [x, len] of [[14, 2], [17, 4]]) { for (let i = 0; i < len; i++) f.set(x, my - 2 + i, 's'); f.set(x, my - 2 + len, 'y') } } // snot from the nose, in front
    else if (state === 'sleepy') { for (const x of [14, 15, 16, 17]) f.set(x, my, 'k'); f.set(14, my + 1, 'k'); f.set(15, my + 1, 't'); f.set(16, my + 1, 't'); f.set(17, my + 1, 'k'); if (my + 2 < cy + hry - 0.5) { f.set(15, my + 2, 'k'); f.set(16, my + 2, 'k') } }
    else if (state === 'critical') { f.set(CX - 0.5, my, 'k'); f.set(CX + 0.5, my, 'k'); f.set(CX - 0.5, my + 1, 'k'); f.set(CX + 0.5, my + 1, 'k') }
    else if (state === 'dead') { for (let i = -mw; i <= mw; i++) f.set(CX + i + 0.5, my, 'k'); f.set(CX + 0.5, my + 1, 't'); f.set(CX + 0.5, my + 2, 't') }
  }
}

// fill 1-pixel holes inside a layer
function fillHoles(L) { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!L.has(x, y) && L.has(x - 1, y) && L.has(x + 1, y) && L.has(x, y - 1) && L.has(x, y + 1)) L.g[y][x] = L.g[y][x - 1] }
// keep only what is 8-connected to the body; everything else is a stray pixel and is deleted
function removeStragglers(ls, sx, sy) {
  const U = blank().map(r => r.map(() => false)); ls.forEach(L => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L.g[y][x] !== '.') U[y][x] = true });
  const seen = blank().map(r => r.map(() => false)), st = [];
  let start = null; for (let y = sy; y < H && !start; y++) if (U[y][sx]) start = [sx, y]; if (!start) for (let y = 0; y < H && !start; y++) for (let x = 0; x < W && !start; x++) if (U[y][x]) start = [x, y];
  if (!start) return 0; st.push(start); seen[start[1]][start[0]] = true;
  while (st.length) { const [x, y] = st.pop(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && U[ny][nx] && !seen[ny][nx]) { seen[ny][nx] = true; st.push([nx, ny]) } } }
  let removed = 0; ls.forEach(L => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L.g[y][x] !== '.' && !seen[y][x]) { L.g[y][x] = '.'; removed++ } });
  return removed;
}
// retro shading: light on the top-left edge, dark on the bottom-right edge (mid color only)
function shade(L) { const src = L.g.map(r => r.slice()); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (src[y][x] === 'm') { const e = (a, b) => !(a >= 0 && b >= 0 && a < W && b < H && src[b][a] !== '.'); if (e(x, y - 1) || e(x - 1, y)) L.g[y][x] = 'l'; else if (e(x, y + 1) || e(x + 1, y)) L.g[y][x] = 'd' } }

function toSvg(c, scale) {
  let o = ''; c.grid.forEach((row, y) => { let x = 0; while (x < W) { const ch = row[x]; if (ch === '.') { x++; continue } let e = x; while (e < W && row[e] === ch) e++; o += `<rect x="${x * scale}" y="${y * scale}" width="${(e - x) * scale}" height="${scale}" fill="${c.palette[ch] || '#f0f'}"/>`; x = e } });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W * scale} ${H * scale}" shape-rendering="crispEdges">${o}</svg>`;
}
if (typeof module !== 'undefined') module.exports = { makeCreature, toSvg, birthGenome, W, H };

});

// ===== runpet-creature.js =====
__define("runpet-creature", function (module, require) {
// Glue between the v2 engine and the creature generator: seeds, stat normalization and mood -> face state.
// Pure functions, no Scriptable APIs. The same seed always draws the same creature.
const G = require('./creature-gen.js');
const STATS = ['strength', 'speed', 'endurance', 'agility', 'aqua', 'mind'];

function hash(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36) }
const digest = stats => STATS.map(s => Math.round((stats && stats[s]) || 0)).join('.');

// Seed of generation g. Generation 1 comes from the user and the birth date; every heir also uses what ended its parent
// (the start time of the activity that completed level 50, or the day of death) and the parent's stats, so heirs differ.
// graveyard[i] is the hall entry of generation i + 1.
function seedFor(userKey, gen, born, graveyard) {
  const uk = String(userKey == null ? 'anonymous' : userKey);
  if (gen <= 1) return 'pet|' + uk + '|1|' + born;
  const prev = (graveyard || [])[gen - 2];
  const basis = prev ? [prev.kind, prev.gloryStart || prev.ended, digest(prev.stats)].join('|') : born;
  return 'pet|' + uk + '|' + gen + '|' + basis;
}

// stats in points -> 0..1 for the generator. Shares decide the shape, the level decides how strongly it shows.
function traitStats(stats, level) {
  const total = STATS.reduce((t, s) => t + (stats[s] || 0), 0) || 1, k = 0.35 + 0.65 * Math.min(1, level / 50);
  const o = {}; STATS.forEach(s => { o[s] = Math.max(0, Math.min(1, (stats[s] || 0) / total * 2.2)) * k }); return o;
}
const mutationOf = c => 1 - Math.exp(-((c.sickDays || 0) + 2 * (c.criticalDays || 0)) / 25);
const wearyOf = c => 1 - Math.exp(-(c.tiredDays || 0) / 20);
const FACE = { happy: 'happy', worried: 'worried', sick: 'sick', critical: 'critical', recovering: 'worried', sleepy: 'sleepy', dead: 'dead', glory: 'glory' };

// summary = engine2.summarize(state) (or a hall entry with kind 'death' | 'glory'). Returns {grid, palette, info}.
function forPet(userKey, summary, born, graveyard, gen) {
  const hall = summary.kind != null;
  const level = summary.level, mood = hall ? (summary.kind === 'glory' ? 'glory' : 'dead') : summary.mood;
  const stats = summary.stats || {};
  const seed = seedFor(userKey, gen == null ? (summary.generation || summary.gen) : gen, born, graveyard);
  return G.makeCreature(seed, traitStats(stats, level), { level: Math.min(1, level / 50), mutation: mutationOf(summary), fatigue: wearyOf(summary), state: FACE[mood] || 'happy' });
}
if (typeof module !== 'undefined') module.exports = { seedFor, traitStats, forPet, mutationOf, wearyOf, FACE, digest };

});

// ===== runpet-hall.js =====
__define("runpet-hall", function (module, require) {
// Hall of fame page (HTML) for runpet v2: every creature of the user, in order, with how it ended. Pure function.
// Used by the computer runner and, through runpet2-hall-widget.js, shown in a Scriptable WebView on the iPhone.
// data: { pet (engine2 summary), userKey, birth }. lang: 'en' | 'es'.
const G = require('./creature-gen.js');
const C = require('./runpet-creature.js');

const TX = {
  en: { title: 'Hall of fame', now: 'Living now', glory: 'GLORY: reached level 50', death: 'Died', born: 'Born', ended: 'Ended', days: 'days', km: 'km', level: 'Level',
        active: 'active days', sick: 'sick days', critical: 'critical days', tired: 'tired days', top: 'Main sports', total: 'creatures so far', gen: 'No.',
        stats: { strength: 'Strength', speed: 'Speed', endurance: 'Endurance', agility: 'Agility', aqua: 'Aqua', mind: 'Mind' }, mood: 'Mood', health: 'Health', streak: 'Streak' },
  es: { title: 'Salón de la fama', now: 'Viva ahora', glory: 'GLORIA: llegó al nivel 50', death: 'Murió', born: 'Nació', ended: 'Terminó', days: 'días', km: 'km', level: 'Nivel',
        active: 'días activos', sick: 'días enferma', critical: 'días crítica', tired: 'días cansada', top: 'Deportes principales', total: 'criaturas hasta ahora', gen: 'N.º',
        stats: { strength: 'Fuerza', speed: 'Velocidad', endurance: 'Resistencia', agility: 'Agilidad', aqua: 'Acuático', mind: 'Mente' }, mood: 'Estado', health: 'Salud', streak: 'Racha' }
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function bars(stats, t) {
  const max = Math.max(1, ...Object.values(stats));
  return Object.keys(t.stats).map(k => '<div class="row"><span>' + t.stats[k] + '</span><i><b style="width:' + Math.round((stats[k] || 0) / max * 100) + '%"></b></i><em>' + (stats[k] || 0) + '</em></div>').join('');
}
function card(svg, cls, head, lines, stats, t) {
  return '<div class="card ' + cls + '"><div class="pic">' + svg + '</div><div class="txt"><h3>' + head + '</h3>' + lines.map(l => '<p>' + l + '</p>').join('') + bars(stats, t) + '</div></div>';
}

function buildHallHtml(data, lang) {
  const t = TX[lang] || TX.en, pet = data.pet, grave = pet.graveyard || [];
  const svgOf = (entry, gen) => G.toSvg(C.forPet(data.userKey, entry, entry.born, grave, gen), 5);
  let cards = '';
  grave.slice().reverse().forEach(e => { // newest first (the seeds still use the original order)
    const win = e.kind === 'glory';
    cards += card(svgOf(e, e.gen), win ? 'glory' : 'dead',
      t.gen + ' ' + e.gen + ' · ' + (win ? '★ ' + t.glory : '✝ ' + t.death) + ' · ' + t.level + ' ' + e.level,
      [t.born + ' ' + e.born + ' → ' + t.ended + ' ' + e.ended + ' (' + e.days + ' ' + t.days + ')', e.km + ' ' + t.km + ' · ' + e.activeDays + ' ' + t.active,
       e.sickDays + ' ' + t.sick + ' · ' + e.criticalDays + ' ' + t.critical + ' · ' + e.tiredDays + ' ' + t.tired, t.top + ': ' + esc((e.topDisciplines || []).join(', ') || '-')], e.stats, t);
  });
  const now = card(G.toSvg(C.forPet(data.userKey, pet, pet.born, grave, pet.generation), 5), 'live',
    t.gen + ' ' + pet.generation + ' · ' + t.now + ' · ' + t.level + ' ' + pet.level,
    [t.born + ' ' + pet.born + ' · ' + t.mood + ': ' + pet.mood + ' · ' + t.health + ' ' + pet.health + ' · ' + t.streak + ' ' + pet.streak,
     pet.km + ' ' + t.km + ' · ' + pet.activeDays + ' ' + t.active, pet.sickDays + ' ' + t.sick + ' · ' + pet.criticalDays + ' ' + t.critical + ' · ' + pet.tiredDays + ' ' + t.tired], pet.stats, t);
  const css = 'body{background:#14182a;color:#e8e8ff;font:14px system-ui,sans-serif;margin:16px}h1{color:#ffd75e}.sub{color:#9aa0c8;margin-bottom:12px}' +
    '.card{display:flex;gap:14px;background:#1c2240;border-radius:10px;padding:12px;margin:10px 0;border-left:6px solid #5ec6a0}.card.glory{border-color:#ffd75e}.card.dead{border-color:#777}.card.live{border-color:#7dffb0}' +
    '.pic svg{width:160px;height:160px;image-rendering:pixelated}@media(max-width:520px){.card{flex-direction:column;align-items:center}.pic svg{width:200px;height:200px}.txt{width:100%}}.txt{flex:1}h3{margin:0 0 6px;color:#ffd75e}p{margin:2px 0;color:#c8ccf0}' +
    '.row{display:flex;align-items:center;gap:8px;margin:1px 0;font-size:12px}.row span{width:84px;color:#9aa0c8}.row i{flex:1;height:7px;background:#2a3050}.row b{display:block;height:7px;background:#5ec6a0}.row em{width:60px;font-style:normal}';
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + t.title + '</title><style>' + css + '</style></head><body>' +
    '<h1>' + t.title + '</h1><div class="sub">' + pet.creatures + ' ' + t.total + '</div>' + now + cards + '</body></html>';
}
// The data of the page from a saved checkpoint (no network): the last result plus the full hall of fame kept in the engine state.
function fromCheckpoint(cp) {
  const r = JSON.parse(JSON.stringify(cp.last.res)), have = (cp.state && cp.state.graveyard) || [], seen = new Set(have.map(g => g.gen + g.kind));
  r.pet.graveyard = have.concat((r.pet.graveyardExtra || []).filter(g => !seen.has(g.gen + g.kind)));
  delete r.pet.graveyardExtra;
  return r;
}
if (typeof module !== 'undefined') module.exports = { buildHallHtml, fromCheckpoint, TX };

});

// ===== runpet2-hall-widget.js =====
// Runpet v2 hall of fame (Scriptable adapter): opens the hall of fame page from the pet saved by the RunPet script.
// It reads runpet2-checkpoint.json (no network, no Garmin key) and shows the page full screen. Run it by tapping it in Scriptable.
// This file is combined with the other modules into the single file runpet2-hall.js by: node tools/build-runpet.js --hall
const hall = require("./runpet-hall.js");

const ES = String(Device.language()).toLowerCase().startsWith("es");
const T = ES
  ? { title: "RunPet", none: "Todavia no hay mascota guardada. Ejecuta primero el script RunPet dentro de Scriptable.", ok: "OK" }
  : { title: "RunPet", none: "There is no saved pet yet. Run the RunPet script inside Scriptable first.", ok: "OK" };

async function notice(message) {
  const a = new Alert();
  a.title = T.title;
  a.message = message;
  a.addCancelAction(T.ok);
  await a.present();
}

const fm = FileManager.local();
const path = fm.joinPath(fm.documentsDirectory(), "runpet2-checkpoint.json");
let cp = null;
try { cp = fm.fileExists(path) ? JSON.parse(fm.readString(path)) : null; } catch (e) { cp = null; }
if (!cp || !cp.last || !cp.last.res) await notice(T.none);
else await WebView.loadHTML(hall.buildHallHtml(hall.fromCheckpoint(cp), ES ? "es" : "en"), null, null, true);
Script.complete();
