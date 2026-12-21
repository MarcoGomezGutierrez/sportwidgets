// runpet UI: layouts and drawing for the v2 widget. Shared by the Scriptable adapter (runpet2-widget.js) and the Node preview
// (runpet-run.js), so the preview shows exactly what the iPhone draws. Needs the globals DrawContext, Color, Rect and Size.
const engine = require("./runpet-engine.js");
const creatureLib = require("./runpet-creature.js");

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
  en: { lv: "LV", xp: "XP", health: "HEALTH", streak: "STREAK", day: "DAY", days: "DAYS", kmWeek: "KM WEEK", loading: "LOADING", offline: "OFFLINE", pet: "PET",
        mood: { happy: "HAPPY", worried: "WORRIED", sick: "SICK", critical: "CRITICAL", recovering: "RECOVERING", dead: "DEAD", sleepy: "SLEEPY", glory: "GLORY" }, dayLetters: "MTWTFSS" },
  es: { lv: "NIV", xp: "XP", health: "SALUD", streak: "RACHA", day: "DIA", days: "DIAS", kmWeek: "KM SEMANA", loading: "CARGANDO", offline: "SIN RED", pet: "MASCOTA",
        mood: { happy: "FELIZ", worried: "PREOCUPADO", sick: "ENFERMO", critical: "CRITICO", recovering: "RECUPERANDO", dead: "MUERTO", sleepy: "CANSADO", glory: "GLORIA" }, dayLetters: "LMXJVSD" }
};
const textsFor = lang => STRINGS[String(lang || "en").toLowerCase().startsWith("es") ? "es" : "en"];

// ---------- palettes (only the widget UI; the creature has its own colors) ----------
const PALETTES = {
  arcade: { bg: "#14182a", track: "#2a3050", label: "#9aa0c8", lv: "#ffd75e", xp: "#5ec6a0", streak: "#ff9f43", text: "#e8e8ff", today: "#ffd75e", gym: "#e8e8ff", card: "#1b2140", cardEdge: "#262d52", heart: "#ff4d5e", heartOff: "#2c3354", shadow: "#0e1120", onTrack: "#e8e8ff", onFill: "#14182a" },
  // retro: four greens like an old handheld LCD; mono = the creature is redrawn with the same four shades
  retro:  { bg: "#8bac0f", track: "#7c9a0e", label: "#306230", lv: "#0f380f", xp: "#306230", streak: "#0f380f", text: "#0f380f", today: "#0f380f", gym: "#0f380f", card: "#9bbc0f", cardEdge: "#306230", heart: "#0f380f", heartOff: "#7c9a0e", shadow: "#7c9a0e", onTrack: "#0f380f", onFill: "#9bbc0f", mono: ["#0f380f", "#306230", "#8bac0f", "#9bbc0f"] },
  paper:  { bg: "#f4ecd8", track: "#d9cfb4", label: "#5d5d6b", lv: "#b13e53", xp: "#3b5dc9", streak: "#b13e53", text: "#1a1c2c", today: "#b13e53", gym: "#1a1c2c", card: "#ece2c8", cardEdge: "#d9cfb4", heart: "#c9304a", heartOff: "#d9cfb4", shadow: "#c9bf9f", onTrack: "#1a1c2c", onFill: "#f4ecd8" }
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
function dumbbell(ctx, x, y, col) { px(ctx, x, y, 2, 6, col); px(ctx, x + 2, y + 2, 8, 2, col); px(ctx, x + 10, y, 2, 6, col); }
function healthColor(h, P) { if (P && P.mono) return P.lv; /* retro: four greens only */ return h >= 67 ? "#7dffb0" : h >= 34 ? "#ffd75e" : "#ff6a5e"; }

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
// Daily effort chart: rounded bars with a light top, dotted average line, today in gold, dumbbell on gym days.
function chart(ctx, P, T, week, x0, pitch, bw, base, maxH, letterY, ls, floor) {
  const mx = Math.max(floor || 300, ...week.map(d => d.effort));
  let todayIdx = -1;
  week.forEach((d, i) => { if (!d.future) todayIdx = i; });
  const done = week.filter(d => !d.future), avg = done.reduce((t, d) => t + d.effort, 0) / Math.max(1, done.length);
  px(ctx, x0 - 3, base + 1, (week.length - 1) * pitch + bw + 6, 1, P.track);
  if (avg > 0) { const ay = Math.round(base - avg / mx * maxH); for (let x = x0 - 3; x < x0 + (week.length - 1) * pitch + bw + 3; x += 6) px(ctx, x, ay, 3, 1, P.label) }
  week.forEach((d, i) => {
    const x = x0 + i * pitch, isToday = i === todayIdx;
    const col = isToday ? P.today : P.xp;
    if (d.effort) {
      const h = Math.max(4, Math.round(d.effort / mx * maxH));
      round(ctx, x, base - h + 1, bw, h, col);
      px(ctx, x + 1, base - h + 1, bw - 2, 1, mix(col, "#ffffff", 0.4));
      px(ctx, x + bw - 3, base - h + 3, 2, h - 3, mix(col, "#000000", 0.18));
      if (d.gym) dumbbell(ctx, x + (bw - 12) / 2, base - h - 8, P.gym);
    } else px(ctx, x, base - 1, bw, 2, d.future ? P.card : P.track);
    drawText(ctx, T.dayLetters[i], x + bw / 2, letterY, ls, isToday ? P.today : P.label, "c");
  });
}

// Medium layout B: creature, level, XP and hearts in a left card; kilometers, streak and the weekly chart on the right.
// Health is 5 hearts = 10 lives (a heart is 20 health, a half heart 10).
function mediumB(ctx, P, T, data, cr, prog) {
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
  chart(ctx, P, T, data.week, 138, 27, 19, 134, 62, 140, 2);
}

function creatureScale(cr, maxW, maxH, maxS) { const b = creatureBox(cr); return Math.max(1, Math.min(maxS, Math.floor(maxW / b.w), Math.floor(maxH / b.h))); }
// flame + number, centered on cx (align "c") or starting at x (align "l")
function streakLine(ctx, P, x, y, s, text, align, col, ts) {
  ts = ts || s; // flame scale s, text scale ts
  const w = 8 * s + textWidth(text, ts), x0 = align === "c" ? Math.round(x - w / 2) : x;
  flame(ctx, x0, y, s, col);
  drawText(ctx, text, x0 + 8 * s, y + Math.round((7 * s - 7 * ts) / 2), ts, col);
}

// Small: everything stacked and centered in one card.
function smallLayout(ctx, P, T, data, cr, prog) {
  const pet = data.pet, pct = Math.round(prog * 100) + "%", hc = healthColor(pet.health, P);
  card(ctx, P, 4, 4, 150, 150);
  drawCreatureStanding(ctx, P, cr, 79, 72, creatureScale(cr, 120, 60, 3));
  drawText(ctx, T.lv + " " + pet.level, 79, 81, 2, P.lv, "c", 130);
  fillBar(ctx, P, 14, 99, 130, 11, prog, P.xp, pct);
  hearts(ctx, P, 79 - heartsWidth(3, 2, 5) / 2, 115, 3, 2, pet.health, 5, 5);
  streakLine(ctx, P, 79, 137, 2, String(pet.streak), "c", P.streak);
  if (data.pending || data.offline) statusTag(ctx, P, T, data, 12, 11, "l");
  else if (pet.mood !== "happy") drawText(ctx, T.mood[pet.mood] || "", 12, 11, 1, hc, "l", 62);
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
function largeLayout(ctx, P, T, data, cr, prog) {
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
  chart(ctx, P, T, data.week, 24, 44, 30, 326, 96, 332, 2, 180);
  statusTag(ctx, P, T, data, 168, 11, "l");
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

  if (kind === "small") smallLayout(ctx, P, T, data, cr, prog);
  else if (kind === "medium" && cfg.layout === "a") mediumA(ctx, P, T, data, cr, prog);
  else if (kind === "medium") { // layout b
    mediumB(ctx, P, T, data, cr, prog);
    statusTag(ctx, P, T, data, 330, 4, "r");
  } else largeLayout(ctx, P, T, data, cr, prog);
  return ctx.getImage();
}
if (typeof module !== "undefined") module.exports = { render, textsFor, PALETTES, STRINGS, textWidth };
