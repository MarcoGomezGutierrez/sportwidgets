// runpet UI: layouts and drawing for the v2 widget. Shared by the Scriptable adapter (runpet2-widget.js) and the Node preview
// (runpet-run.js), so the preview shows exactly what the iPhone draws. Needs the globals DrawContext, Color, Rect and Size.
const engine = require("./runpet-engine.js");
const creatureLib = require("./runpet-creature.js");
const iconLib = require("./runpet-icons.js");

// ---------- 5x7 pixel font (drawn with rectangles, no fonts needed) ----------
const GL = {
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ".": ["..", "..", "..", "..", "..", "##", "##"],
  ":": ["..", "..", "##", "..", "..", "##", ".."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "/": ["....#", "....#", "...#.", "..#..", ".#...", "#....", "#...."],
  " ": ["...", "...", "...", "...", "...", "...", "..."],
  "%": ["##..#", "##..#", "...#.", "..#..", ".#...", "#..##", "#..##"],
  "\u00ba": [".#.", "#.#", ".#.", "...", "...", "...", "..."],
  "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "B": ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  "C": [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  "G": [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  "H": ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "I": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  "M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  "N": ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "P": ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  "Q": [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  "U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  "W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  "X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  "Y": ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  "Z": ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"]
};

// ---------- texts (es / en) ----------
const STRINGS = {
  en: { lv: "LV", xp: "XP", health: "HEALTH", streak: "STREAK", day: "DAY", days: "DAYS", kmWeek: "KM WEEK", kmShort: "KM", loading: "LOADING", offline: "OFFLINE", pet: "PET",
        mood: { happy: "HAPPY", worried: "WORRIED", sick: "SICK", critical: "CRITICAL", recovering: "RECOVERING", dead: "DEAD", sleepy: "SLEEPY", glory: "GLORY" }, dayLetters: "MTWTFSS" },
  es: { lv: "NIV", xp: "XP", health: "SALUD", streak: "RACHA", day: "DIA", days: "DIAS", kmWeek: "KM SEMANA", kmShort: "KM", loading: "CARGANDO", offline: "SIN RED", pet: "MASCOTA",
        mood: { happy: "FELIZ", worried: "PREOCUPADO", sick: "ENFERMO", critical: "CRITICO", recovering: "RECUPERANDO", dead: "MUERTO", sleepy: "CANSADO", glory: "GLORIA" }, dayLetters: "LMXJVSD" }
};
const textsFor = lang => STRINGS[String(lang || "en").toLowerCase().startsWith("es") ? "es" : "en"];

// ---------- palettes (only the widget UI; the creature has its own colors) ----------
const PALETTES = {
  arcade: { bg: "#14182a", track: "#2a3050", label: "#9aa0c8", lv: "#ffd75e", xp: "#5ec6a0", streak: "#ff9f43", text: "#e8e8ff", today: "#ffd75e", gym: "#e8e8ff", card: "#1b2140", cardEdge: "#262d52", heart: "#ff4d5e", heartOff: "#2c3354", shadow: "#0e1120", good: "#7dffb0", warn: "#ffd75e", bad: "#ff6a5e", onTrack: "#e8e8ff", onFill: "#14182a" },
  // retro: four greens like an old handheld LCD; mono = the creature is redrawn with the same four shades
  retro:  { bg: "#8bac0f", track: "#7c9a0e", label: "#306230", lv: "#0f380f", xp: "#306230", streak: "#0f380f", text: "#0f380f", today: "#0f380f", gym: "#0f380f", card: "#9bbc0f", cardEdge: "#306230", heart: "#0f380f", heartOff: "#7c9a0e", shadow: "#7c9a0e", onTrack: "#0f380f", onFill: "#9bbc0f", mono: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"] },
  paper:  { bg: "#f4ecd8", track: "#d9cfb4", label: "#5d5d6b", lv: "#b13e53", xp: "#3b5dc9", streak: "#b13e53", text: "#1a1c2c", today: "#b13e53", gym: "#1a1c2c", card: "#ece2c8", cardEdge: "#d9cfb4", heart: "#c9304a", heartOff: "#d9cfb4", shadow: "#c9bf9f", good: "#2f7d4f", warn: "#a8741a", bad: "#b13e53", onTrack: "#1a1c2c", onFill: "#f4ecd8" },
  // neon: same colors as the neon style of the weekly km widget
  neon:   { bg: "#1b0b2e", track: "#43246b", label: "#b39ddb", lv: "#00e5ff", xp: "#00e5ff", streak: "#ff9a3c", text: "#ffffff", today: "#ff2e97", gym: "#ffffff", card: "#26113f", cardEdge: "#5a2f8f", heart: "#ff2e97", heartOff: "#43246b", shadow: "#12061f", good: "#5dffb0", warn: "#ffd75e", bad: "#ff6a6a", onTrack: "#ffffff", onFill: "#1b0b2e" }
};

// ---------- drawing primitives (DrawContext, Color, Rect and Size come from Scriptable or from the Node preview) ----------
function px(ctx, x, y, w, h, col) {
  ctx.setFillColor(new Color(col));
  ctx.fillRect(new Rect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)));
}
function textWidth(t, s) {
  let w = 0;
  for (const ch of t) w += (GL[ch][0].length + 1) * s;
  return w - s;
}
function fitScale(t, s, maxW) { while (s > 1 && textWidth(t, s) > maxW) s--; return s; }
// align: "l" (default), "r" (x is the right edge), "c" (x is the center)
function drawText(ctx, text, x, y, s, col, align, maxW, clip) { // clip = [x0, x1]: only the part of the text inside is drawn
  const t = String(text).toUpperCase().split("").filter(ch => GL[ch]).join("");
  if (maxW) s = fitScale(t, s, maxW);
  if (align === "r") x -= textWidth(t, s);
  else if (align === "c") x -= textWidth(t, s) / 2;
  for (const ch of t) {
    const g = GL[ch];
    for (let r = 0; r < 7; r++) {
      let q = 0;
      while (q < g[r].length) { // merge horizontal runs into one rectangle
        if (g[r][q] !== "#") { q++; continue; }
        let e = q;
        while (e < g[r].length && g[r][e] === "#") e++;
        { let a = x + q * s, b = a + (e - q) * s; if (clip) { a = Math.max(a, clip[0]); b = Math.min(b, clip[1]) } if (b > a) px(ctx, a, y + r * s, b - a, s, col) }
        q = e;
      }
    }
    x += (g[0].length + 1) * s;
  }
}
// The creature is a 32x32 grid of palette letters; equal neighbours are merged into one rectangle.
function drawCreature(ctx, cr, x, y, sc) {
  for (let j = 0; j < cr.grid.length; j++) {
    let i = 0;
    while (i < cr.grid[j].length) {
      const c = cr.grid[j][i];
      if (c === ".") { i++; continue; }
      let e = i;
      while (e < cr.grid[j].length && cr.grid[j][e] === c) e++;
      px(ctx, x + i * sc, y + j * sc, (e - i) * sc, sc, cr.palette[c] || "#ff00ff");
      i = e;
    }
  }
}
// the color of the mood text: palette specific (bright on dark backgrounds, dark on paper, retro keeps its four greens)
function healthColor(h, P) { if (P.mono) return P.lv; return h >= 67 ? P.good : h >= 34 ? P.warn : P.bad; }

// ---------- nicer primitives (cards, hearts, bars, flame, creature standing on a ground shadow) ----------
function mix(a, b, t) {
  const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const x = h(a), y = h(b);
  return "#" + x.map((v, i) => ("0" + Math.round(v + (y[i] - v) * t).toString(16)).slice(-2)).join("");
}
// rectangle with the four corner pixels cut
function round(ctx, x, y, w, h, col) { px(ctx, x + 1, y, w - 2, h, col); px(ctx, x, y + 1, w, h - 2, col); }
function card(ctx, P, x, y, w, h) { round(ctx, x, y, w, h, P.cardEdge); round(ctx, x + 1, y + 1, w - 2, h - 2, P.card); }
// progress bar with a rounded track, a lighter top edge and a one pixel gap before the end
function fillBar(ctx, P, x, y, w, h, frac, col, label) {
  round(ctx, x, y, w, h, P.track);
  const fw = Math.round((w - 2) * Math.max(0, Math.min(1, frac)));
  if (fw > 0) { round(ctx, x + 1, y + 1, fw, h - 2, col); px(ctx, x + 2, y + 1, Math.max(0, fw - 2), 1, mix(col, "#ffffff", 0.35)) }
  if (label) { // right aligned; the part over the fill and the part over the empty track get different colors so it always reads
    const ty = y + Math.round((h - 7) / 2), tx = x + w - 4, fx = x + 1 + fw;
    drawText(ctx, label, tx, ty, 1, P.onFill, "r", 0, [0, fx]);
    drawText(ctx, label, tx, ty, 1, P.onTrack, "r", 0, [fx, 1e9]);
  }
}
const HEART = [".oo.oo.", "ooooooo", "ooooooo", ".ooooo.", "..ooo..", "...o..."];
// state: 2 full, 1 half (left side), 0 empty. s = pixel size. Highlight at the top left, shade at the bottom right.
function heart(ctx, P, x, y, s, state) {
  HEART.forEach((row, r) => { for (let c = 0; c < 7; c++) {
    if (row[c] !== "o") continue;
    const on = state === 2 || (state === 1 && c <= 3);
    let col = on ? P.heart : P.heartOff;
    if (on && r === 1 && c === 1) col = mix(P.heart, "#ffffff", 0.55);
    else if (on && r === 1 && c === 2) col = mix(P.heart, "#ffffff", 0.25);
    else if (on && (r >= 3 || c >= 5) && c >= 3) col = mix(P.heart, "#000000", 0.25);
    px(ctx, x + c * s, y + r * s, s, s, col);
  } });
}
// health 0-100 -> n hearts, each worth 100/n, half hearts in between
function hearts(ctx, P, x, y, s, gap, health, n, perRow) {
  const units = Math.round(health / (100 / n) * 2); // half hearts
  for (let i = 0; i < n; i++) {
    const st = units >= 2 * (i + 1) ? 2 : units === 2 * i + 1 ? 1 : 0;
    heart(ctx, P, x + (i % perRow) * (7 * s + gap), y + Math.floor(i / perRow) * (6 * s + gap), s, st);
  }
}
function heartsWidth(s, gap, perRow) { return perRow * 7 * s + (perRow - 1) * gap }
function flame(ctx, x, y, s, col) {
  ["..#..", "..##.", ".###.", "##.##", "#####", "#####", ".###."].forEach((row, r) => { for (let c = 0; c < 5; c++) if (row[c] === "#") px(ctx, x + c * s, y + r * s, s, s, col) });
  px(ctx, x + 2 * s, y + 4 * s, s, 2 * s, mix(col, "#ffffff", 0.6));
}
const boxCache = new WeakMap();
function creatureBox(cr) {
  if (boxCache.has(cr)) return boxCache.get(cr);
  let r0 = 99, r1 = 0, c0 = 99, c1 = 0;
  cr.grid.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== ".") { r0 = Math.min(r0, j); r1 = Math.max(r1, j); c0 = Math.min(c0, i); c1 = Math.max(c1, i) } });
  const b = { r0, r1, c0, c1, w: c1 - c0 + 1, h: r1 - r0 + 1 };
  boxCache.set(cr, b);
  return b;
}
// The creature stands with its feet on `bottom`, centered on cx, over a small ground shadow.
function monoCreature(cr, shades) {
  const lum = h => (0.3 * parseInt(h.slice(1, 3), 16) + 0.59 * parseInt(h.slice(3, 5), 16) + 0.11 * parseInt(h.slice(5, 7), 16)) / 255;
  const palette = {};
  for (const k of Object.keys(cr.palette)) palette[k] = shades[Math.min(3, Math.floor(lum(cr.palette[k]) * 4.4 + 0.5))];
  return { grid: cr.grid, palette };
}
function drawCreatureStanding(ctx, P, cr0, cx, bottom, sc) {
  const b = creatureBox(cr0), w = b.w * sc, cr = P.mono ? monoCreature(cr0, P.mono) : cr0;
  const sw = Math.round(w * 0.8);
  round(ctx, cx - sw / 2, bottom, sw, 3, P.shadow);
  px(ctx, cx - sw / 2 + 3, bottom + 3, sw - 6, 1, P.shadow);
  drawCreature(ctx, cr, Math.round(cx - (b.c0 + b.w / 2) * sc), bottom - (b.r1 + 1) * sc, sc);
}
function drawIcon(ctx, x, y, name, col) {
  (iconLib.ICONS[name] || iconLib.ICONS.other).forEach((row, r) => {
    let c = 0;
    while (c < row.length) {
      if (row[c] !== "#") { c++; continue; }
      let e = c;
      while (e < row.length && row[e] === "#") e++;
      px(ctx, x + c, y + r, e - c, 1, col);
      c = e;
    }
  });
}
// Prototype layout "c": the bars measure km instead of effort (a yoga or gym day has no bar, only its icons). Set by render().
let CHART_KM = false;
const dayValue = d => (CHART_KM ? d.km : d.effort) || 0;
function fmtKm(km) { return String(km >= 100 ? Math.round(km) : Math.round(km * 10) / 10); }
// Daily effort chart: rounded bars with a light top, dotted average line, today in gold. Above each bar: the km of the day and, stacked
// upwards in the order the activities started, the icon of each sport (at most 3). The bars are as tall as the room left over.
// maxH = total height of the chart area (bars + km + icons). floor = effort that fills a whole bar at least.
function chart(ctx, P, T, week, x0, pitch, bw, base, maxH, letterY, ls, floor, opts) {
  opts = Object.assign({ avg: "dim" }, opts || {}); // the faint dotted average line is the default
  opts.avg = opts.avg || "dim";
  const icons = week.map(d => d.sports || (d.gym ? ["strength"] : []));
  // one honest scale for the whole week: the tallest day fills the area under its km label, so a bar is always as tall as its effort.
  // The icons live INSIDE the bar (first activity at the bottom) and the ones that do not fit continue above the km number.
  const maxEffort = week.reduce((m, d) => Math.max(m, dayValue(d)), 0);
  const perEffort = (maxH - 11) / Math.max(CHART_KM ? 12 : (floor || 120), maxEffort); // a quiet week does not fill the whole chart
  let todayIdx = -1;
  week.forEach((d, i) => { if (!d.future) todayIdx = i; });
  px(ctx, x0 - 3, base + 1, (week.length - 1) * pitch + bw + 6, 1, P.track);
  const done = week.filter(d => !d.future), avg = done.reduce((t, d) => t + dayValue(d), 0) / Math.max(1, done.length);
  const ay = Math.round(base - avg * perEffort), right = x0 + (week.length - 1) * pitch + bw + 3;
  // average, style "dim": a faint dotted line behind everything, like a chart gridline
  if (opts.avg === "dim" && avg > 0) for (let x = x0 - 3; x < right; x += 4) px(ctx, x, ay, 2, 1, mix(P.track, P.label, 0.35));
  // style "marker": two small arrows at the sides pointing at the average height, nothing crosses the labels
  if (opts.avg === "marker" && avg > 0) {
    [[x0 - 9, 1], [right + 1, -1]].forEach(([mx0, dir]) => [0, 1, 2].forEach(k => px(ctx, dir > 0 ? mx0 + k : mx0 + 2 - k, ay - 2 + k, 1, 5 - 2 * k, P.label)));
  }
  week.forEach((d, i) => {
    const x = x0 + i * pitch, isToday = i === todayIdx;
    const col = isToday ? P.today : P.xp;
    if (dayValue(d) > 0) {
      const h = Math.max(4, Math.round(dayValue(d) * perEffort));
      const top = base - h + 1;
      round(ctx, x, top, bw, h, col);
      px(ctx, x + 1, top, bw - 2, 1, mix(col, "#ffffff", 0.4));
      px(ctx, x + bw - 3, top + 2, 2, h - 3, mix(col, "#000000", 0.18));
      const inside = Math.max(0, Math.floor((h - 2) / 10)), ink = P.bg;
      icons[i].slice(0, inside).forEach((n, k) => drawIcon(ctx, Math.round(x + (bw - 9) / 2) - 1, base - 1 - (k + 1) * 10 + 1, n, ink));
      let y = top - 2;
      if (d.km > 0) { y -= 7; const t = fmtKm(d.km); drawText(ctx, t, x + bw / 2, y, 1, isToday ? P.today : P.text, "c"); y -= 2; }
      icons[i].slice(inside).forEach(n => { y -= 9; drawIcon(ctx, Math.round(x + (bw - 9) / 2), y, n, isToday ? P.today : P.gym); y -= 1; });
    } else {
      px(ctx, x, base - 1, bw, 2, d.future ? P.card : P.track);
      // no bar (for example yoga in the km chart): the icons still stand on the axis
      let y = base - 2;
      icons[i].forEach(n => { y -= 9; drawIcon(ctx, Math.round(x + (bw - 9) / 2), y, n, isToday ? P.today : P.gym); y -= 1; });
    }
    drawText(ctx, T.dayLetters[i], x + bw / 2, letterY, ls, isToday ? P.today : P.label, "c");
  });
  // gutter style: the line only shows between the columns and as a darker stripe across the bars that are taller than the average
  if (opts.avg === "gutter" && avg > 0) week.forEach((d, i) => {
    const x = x0 + i * pitch;
    if (d.effort && base - Math.max(4, Math.round(d.effort * perEffort)) + 1 < ay) px(ctx, x + 1, ay, bw - 2, 1, mix(i === todayIdx ? P.today : P.xp, "#000000", 0.4));
    if (i < week.length - 1) px(ctx, x + bw + 1, ay, pitch - bw - 2, 1, P.label);
    if (i === 0) px(ctx, x - 3, ay, 3, 1, P.label);
    if (i === week.length - 1) px(ctx, x + bw, ay, 3, 1, P.label);
  });
}

// Medium layout B: creature, level, XP and hearts in a left card; kilometers, streak and the weekly chart on the right.
// Health is 5 hearts = 10 lives (a heart is 20 health, a half heart 10).
function mediumB(ctx, P, T, data, cr, prog, avg) {
  const pet = data.pet, hc = healthColor(pet.health, P), counter = "N\u00ba " + pet.creatures;
  const lv = T.lv + " " + pet.level, pct = Math.round(prog * 100) + "%";
  const km = String(data.weekTotal);
  // b1: creature, level, XP and hearts stacked in a left card; kilometers, streak and chart on the right
  card(ctx, P, 4, 4, 120, 150);
  const cb = creatureBox(cr); // tall creatures are drawn smaller so they always fit the card
  drawCreatureStanding(ctx, P, cr, 64, 76, Math.max(1, Math.min(3, Math.floor(108 / cb.w), Math.floor(68 / cb.h))));
  drawText(ctx, lv, 64, 87, 2, P.lv, "c", 108);
  drawText(ctx, T.xp, 12, 107, 1, P.label); fillBar(ctx, P, 27, 104, 90, 11, prog, P.xp, pct);
  hearts(ctx, P, 64 - heartsWidth(3, 2, 5) / 2, 124, 3, 2, pet.health, 5, 5); // 5 hearts = 10 lives, a half heart is one life
  drawText(ctx, km, 134, 10, 4, P.text); drawText(ctx, "KM", 134 + textWidth(km, 4) + 6, 26, 2, P.label);
  drawText(ctx, counter, 328, 12, 1, P.label, "r");
  flame(ctx, 134, 46, 2, P.streak); drawText(ctx, T.streak + " " + pet.streak, 150, 48, 2, P.streak);
  chart(ctx, P, T, data.week, 138, 27, 19, 134, 66, 140, 2, 0, { avg: avg, bg: P.bg });
}

function creatureScale(cr, maxW, maxH, maxS) { const b = creatureBox(cr); return Math.max(1, Math.min(maxS, Math.floor(maxW / b.w), Math.floor(maxH / b.h))); }
// flame + number, centered on cx (align "c") or starting at x (align "l")
function streakLine(ctx, P, x, y, s, text, align, col, ts) {
  ts = ts || s; // flame scale s, text scale ts
  const w = 8 * s + textWidth(text, ts), x0 = align === "c" ? Math.round(x - w / 2) : x;
  flame(ctx, x0, y, s, col);
  drawText(ctx, text, x0 + 8 * s, y + Math.round((7 * s - 7 * ts) / 2), ts, col);
}

// Small A: everything stacked and centered in one card. Top: streak (or the state) on the left and the creature number on the right, both on
// the same line; bottom: the km of the week.
function smallLayout(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P), km = String(data.weekTotal);
  card(ctx, P, 4, 4, 150, 150);
  drawCreatureStanding(ctx, P, cr, 79, 72, creatureScale(cr, 120, 60, 3));
  drawText(ctx, T.lv + " " + pet.level, 79, 81, 2, P.lv, "c", 130);
  fillBar(ctx, P, 14, 99, 130, 11, prog, P.xp, pct);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 115, 3, 2, pet.health, 5, 5);
  const gw = textWidth(km, 2) + 4 + textWidth(T.kmShort, 1), gx = Math.round(79 - gw / 2);
  drawText(ctx, km, gx, 136, 2, P.text);
  drawText(ctx, T.kmShort, gx + textWidth(km, 2) + 4, 143, 1, P.label);
  if (data.pending || data.offline) statusTag(ctx, P, T, data, 12, 11, "l");
  else if (pet.mood !== "happy") drawText(ctx, T.mood[pet.mood] || "", 12, 11, 1, hc, "l", 62);
  else streakLine(ctx, P, 12, 11, 1, String(pet.streak), "l", P.streak);
  drawText(ctx, "N\u00ba " + pet.creatures, 146, 11, 1, P.label, "r");
}

// Medium A: the pet is the protagonist (big creature, level, XP, hearts, streak and the km of the week).
function mediumA(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 114, 150);
  drawCreatureStanding(ctx, P, cr, 61, 118, creatureScale(cr, 104, 96, 4));
  drawText(ctx, T.mood[pet.mood] || "", 61, 134, 2, hc, "c", 104);
  drawText(ctx, T.lv + " " + pet.level, 130, 12, 3, P.lv);
  drawText(ctx, "N\u00ba " + pet.creatures, 326, 14, 1, P.label, "r");
  drawText(ctx, T.xp, 130, 44, 1, P.label); fillBar(ctx, P, 146, 40, 180, 13, prog, P.xp, pct);
  hearts(ctx, P, 130, 62, 4, 3, pet.health, 5, 5);
  streakLine(ctx, P, 130, 94, 2, T.streak + " " + pet.streak + " " + (pet.streak === 1 ? T.day : T.days), "l", P.streak);
  const km = String(data.weekTotal);
  drawText(ctx, km, 130, 118, 4, P.text);
  drawText(ctx, T.kmWeek, 130 + textWidth(km, 4) + 8, 139, 1, P.label);
  statusTag(ctx, P, T, data, 326, 3, "r");
}

// Large: a pet card on top and a weekly chart card below.
function largeLayout(ctx, P, T, data, cr, prog, avg) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 330, 172);
  drawCreatureStanding(ctx, P, cr, 80, 142, creatureScale(cr, 140, 120, 5));
  drawText(ctx, T.mood[pet.mood] || "", 80, 153, 2, hc, "c", 140);
  drawText(ctx, "N\u00ba " + pet.creatures, 326, 12, 1, P.label, "r");
  drawText(ctx, T.lv + " " + pet.level, 168, 24, 4, P.lv);
  drawText(ctx, T.xp, 168, 66, 1, P.label); fillBar(ctx, P, 184, 62, 142, 13, prog, P.xp, pct);
  hearts(ctx, P, 168, 86, 4, 3, pet.health, 5, 5);
  streakLine(ctx, P, 168, 122, 3, T.streak + " " + pet.streak, "l", P.streak, 2);
  card(ctx, P, 4, 182, 330, 168);
  const km = String(data.weekTotal);
  drawText(ctx, km, 18, 194, 4, P.text);
  drawText(ctx, T.kmWeek, 18 + textWidth(km, 4) + 8, 208, 2, P.label);
  chart(ctx, P, T, data.week, 24, 44, 30, 326, 100, 332, 2, 180, { avg: avg, bg: P.card });
  statusTag(ctx, P, T, data, 168, 11, "l");
}

// Small B (and C): level top left, creature number top right, a smaller creature, then streak (left) and km of the week (right) over the XP
// bar, the hearts and a mini chart of the week (B = effort of each day, C = km of each day).
function smallB(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P), km = String(data.weekTotal);
  card(ctx, P, 4, 4, 150, 150);
  drawText(ctx, T.lv, 12, 11, 1, P.label);
  drawText(ctx, String(pet.level), 12, 21, 3, P.lv);
  drawText(ctx, "N\u00ba " + pet.creatures, 146, 11, 1, P.label, "r");
  drawCreatureStanding(ctx, P, cr, 79, 82, creatureScale(cr, 104, 72, 4));
  // streak on the left, km on the right, same small size as the streak of the small A, on one line over the XP bar
  streakLine(ctx, P, 12, 86, 1, String(pet.streak), "l", P.streak);
  drawText(ctx, T.kmShort, 146, 86, 1, P.label, "r");
  drawText(ctx, km, 146 - textWidth(T.kmShort, 1) - 4, 86, 1, P.text, "r");
  fillBar(ctx, P, 12, 98, 134, 11, prog, P.xp, pct);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 113, 3, 2, pet.health, 5, 5);
  // a state other than happy (or LOADING / OFFLINE) is written under the hearts, above the mini chart
  if (data.pending || data.offline) statusTag(ctx, P, T, data, 79, 131, "c");
  else if (pet.mood !== "happy") drawText(ctx, T.mood[pet.mood] || "", 79, 131, 1, hc, "c", 134);
  const mx = Math.max(CHART_KM ? 12 : 180, ...data.week.map(dayValue));
  data.week.forEach((d, i) => {
    const x = 20 + i * 18, h = dayValue(d) ? Math.max(2, Math.round(dayValue(d) / mx * 8)) : 1;
    const today = !d.future && (i === data.week.length - 1 || data.week[i + 1].future);
    round(ctx, x, 147 - h, 12, h, dayValue(d) ? (today ? P.today : P.xp) : P.track);
  });
}

// Large B: big creature as the hero, then a row with hearts and XP, then the weekly chart.
function largeB(ctx, P, T, data, cr, prog, avg) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 330, 142);
  drawCreatureStanding(ctx, P, cr, 169, 122, creatureScale(cr, 170, 104, 6));
  drawText(ctx, T.lv, 14, 12, 1, P.label);
  drawText(ctx, String(pet.level), 14, 22, 5, P.lv);
  drawText(ctx, "N\u00ba " + pet.creatures, 326, 12, 1, P.label, "r");
  const st = String(pet.streak), sw = 8 * 3 + textWidth(st, 3);
  streakLine(ctx, P, 326 - sw, 26, 3, st, "l", P.streak);
  drawText(ctx, T.mood[pet.mood] || "", 169, 130, 2, hc, "c", 200);
  card(ctx, P, 4, 152, 150, 48);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 167, 3, 2, pet.health, 5, 5);
  card(ctx, P, 160, 152, 174, 48);
  drawText(ctx, T.xp, 170, 158, 1, P.label);
  fillBar(ctx, P, 170, 170, 154, 20, prog, P.xp, pct);
  card(ctx, P, 4, 206, 330, 144);
  const km = String(data.weekTotal);
  drawText(ctx, km, 16, 214, 3, P.text);
  drawText(ctx, T.kmWeek, 16 + textWidth(km, 3) + 8, 224, 2, P.label);
  chart(ctx, P, T, data.week, 24, 44, 30, 322, 84, 328, 2, 180, { avg: avg, bg: P.card });
  statusTag(ctx, P, T, data, 170, 158 + 0, "r");
}

function statusTag(ctx, P, T, data, x, y, align) {
  const tag = data.pending ? T.loading : (data.offline ? T.offline : null);
  if (tag) drawText(ctx, tag, x, y, 1, P.label, align);
}

// data: {pet (engine2 summary), week, weekTotal, birth, userKey, pending, offline}. kind: small | medium | large.
function render(kind, cfg, data, lang) {
  const P = PALETTES[cfg.palette] || PALETTES.arcade, T = textsFor(lang), pet = data.pet;
  const size = kind === "small" ? [158, 158] : kind === "large" ? [338, 354] : [338, 158];
  const ctx = new DrawContext();
  ctx.size = new Size(size[0], size[1]);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  px(ctx, 0, 0, size[0], size[1], P.bg);
  const cr = data.creature || creatureLib.forPet(data.userKey, pet, pet.born, pet.graveyard, pet.generation);
  const L = pet.level;
  const prog = L >= 50 ? 1 : Math.max(0, Math.min(1, (pet.xp - engine.xpForLevel(L)) / (engine.xpForLevel(L + 1) - engine.xpForLevel(L))));

  CHART_KM = cfg.layout === "c";
  const lay = cfg.layout === "c" ? "b" : cfg.layout; // c = b with km bars (prototype)
  if (kind === "small") (lay === "b" ? smallB : smallLayout)(ctx, P, T, data, cr, prog);
  else if (kind === "medium" && lay === "a") mediumA(ctx, P, T, data, cr, prog);
  else if (kind === "medium") { // layout b
    mediumB(ctx, P, T, data, cr, prog, cfg.avg);
    statusTag(ctx, P, T, data, 330, 4, "r");
  } else (lay === "b" ? largeB : largeLayout)(ctx, P, T, data, cr, prog, cfg.avg);
  return ctx.getImage();
}
if (typeof module !== "undefined") module.exports = { render, textsFor, PALETTES, STRINGS, textWidth, drawText, GL };
