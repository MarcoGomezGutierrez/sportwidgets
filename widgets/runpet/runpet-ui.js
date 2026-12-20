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
  arcade: { bg: "#14182a", track: "#2a3050", label: "#9aa0c8", lv: "#ffd75e", xp: "#5ec6a0", streak: "#ff9f43", text: "#e8e8ff", today: "#ffd75e", gym: "#e8e8ff" },
  paper:  { bg: "#f4ecd8", track: "#d9cfb4", label: "#5d5d6b", lv: "#b13e53", xp: "#3b5dc9", streak: "#b13e53", text: "#1a1c2c", today: "#b13e53", gym: "#1a1c2c" }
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
function drawText(ctx, text, x, y, s, col, align, maxW) {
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
        px(ctx, x + q * s, y + r * s, (e - q) * s, s, col);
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
function blocks(ctx, x, y, n, total, w, gap, h, col, off) {
  for (let i = 0; i < total; i++) px(ctx, x + i * (w + gap), y, w, h, i < n ? col : off);
}
function dumbbell(ctx, x, y, col) { px(ctx, x, y, 2, 6, col); px(ctx, x + 2, y + 2, 8, 2, col); px(ctx, x + 10, y, 2, 6, col); }
function healthColor(h) { return h >= 67 ? "#7dffb0" : h >= 34 ? "#ffd75e" : "#ff6a5e"; }

// Bars show the effort of each day (any sport); a dumbbell marks days with strength work.
function weekBars(ctx, P, T, week, x0, pitch, bw, base, maxH, letterY, letterScale) {
  const mx = Math.max(300, ...week.map(d => d.effort));
  let todayIdx = -1;
  week.forEach((d, i) => { if (!d.future) todayIdx = i; });
  week.forEach((d, i) => {
    const x = x0 + i * pitch;
    const h = d.effort ? Math.max(3, d.effort / mx * maxH) : 2;
    px(ctx, x, base - h, bw, h, d.effort ? (i === todayIdx ? P.today : P.xp) : P.track);
    if (d.gym) dumbbell(ctx, x + (bw - 12) / 2, base - h - 9, P.gym);
    drawText(ctx, T.dayLetters[i], x + bw / 2, letterY, letterScale, P.label, "c");
  });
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
  const hc = healthColor(pet.health), mood = T.mood[pet.mood] || "";
  const streakTxt = T.streak + " " + pet.streak + " " + (pet.streak === 1 ? T.day : T.days);
  const lvTxt = T.lv + " " + L;
  const counter = T.pet + " " + pet.creatures;

  if (kind === "small") {
    drawCreature(ctx, cr, 15, -8, 4);
    drawText(ctx, lvTxt, 79, 114, 2, P.lv, "c");
    drawText(ctx, mood, 79, 131, 1, hc, "c");
    blocks(ctx, 19, 141, Math.round(pet.health / 10), 10, 10, 2, 4, hc, P.track);
    drawText(ctx, T.streak + " " + pet.streak, 79, 149, 1, P.streak, "c");
    statusTag(ctx, P, T, data, 6, 6, "l");
    drawText(ctx, "#" + pet.creatures, 152, 6, 1, P.label, "r");
  } else if (kind === "medium" && cfg.layout === "a") {
    drawCreature(ctx, cr, 4, 24, 4);
    drawText(ctx, lvTxt, 140, 14, 3, P.lv);
    drawText(ctx, mood, 324, 18, 2, hc, "r", 120);
    drawText(ctx, counter, 324, 38, 1, P.label, "r");
    drawText(ctx, T.xp, 140, 52, 2, P.label);
    px(ctx, 172, 53, 152, 10, P.track); px(ctx, 172, 53, Math.round(152 * prog), 10, P.xp);
    drawText(ctx, T.health, 140, 76, 2, P.label, "l", 76);
    blocks(ctx, 220, 77, Math.round(pet.health / 10), 10, 8, 2, 10, hc, P.track);
    drawText(ctx, streakTxt, 140, 100, 2, P.streak, "l", 184);
    drawText(ctx, data.weekTotal + " " + T.kmWeek, 140, 126, 2, P.text, "l", 184);
    statusTag(ctx, P, T, data, 324, 4, "r");
  } else if (kind === "medium") { // layout b
    drawCreature(ctx, cr, 6, 2, 3);
    drawText(ctx, lvTxt, 14, 100, 2, P.lv, "l", 90);
    drawText(ctx, T.streak + " " + pet.streak, 14, 119, 1, P.streak);
    blocks(ctx, 14, 134, Math.round(pet.health / 12.5), 8, 9, 2, 8, hc, P.track);
    drawText(ctx, String(data.weekTotal), 120, 12, 5, P.text);
    drawText(ctx, "KM", 120 + textWidth(String(data.weekTotal), 5) + 8, 28, 2, P.label);
    drawText(ctx, counter, 324, 16, 1, P.label, "r");
    weekBars(ctx, P, T, data.week, 120, 28, 20, 126, 52, 133, 2);
    statusTag(ctx, P, T, data, 324, 4, "r");
  } else { // large
    drawCreature(ctx, cr, 4, 22, 5);
    drawText(ctx, lvTxt, 176, 20, 3, P.lv);
    drawText(ctx, mood, 324, 52, 2, hc, "r", 140);
    drawText(ctx, counter, 324, 43, 1, P.label, "r");
    drawText(ctx, T.xp, 176, 76, 2, P.label);
    px(ctx, 208, 77, 116, 10, P.track); px(ctx, 208, 77, Math.round(116 * prog), 10, P.xp);
    drawText(ctx, T.health, 176, 100, 2, P.label, "l", 72);
    blocks(ctx, 250, 101, Math.round(pet.health / 10), 10, 6, 2, 10, hc, P.track);
    drawText(ctx, streakTxt, 176, 124, 2, P.streak, "l", 148);
    drawText(ctx, String(data.weekTotal), 14, 182, 4, P.text);
    drawText(ctx, T.kmWeek, 14 + textWidth(String(data.weekTotal), 4) + 8, 196, 2, P.label);
    weekBars(ctx, P, T, data.week, 20, 44, 32, 322, 100, 330, 2);
    statusTag(ctx, P, T, data, 324, 4, "r");
  }
  return ctx.getImage();
}
if (typeof module !== "undefined") module.exports = { render, textsFor, PALETTES, STRINGS, textWidth };
