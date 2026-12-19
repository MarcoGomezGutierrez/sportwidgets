// Runpet widget (Scriptable adapter): reads Garmin, advances the pet from a stored checkpoint and draws the widget.
// This file only works inside Scriptable. It is combined with the engine, the generator and the sync module
// into the single file `runpet.js` by `node tools/build-runpet.js`.
//
// Widget Parameter (optional): "species,layout,palette,birth"
//   species: beast
//   layout:  a (pet is the protagonist) | b (pet + weekly bars)       (small is always a)
//   palette: arcade | paper
//   birth:   YYYY-MM-DD. By default the pet is born the day it is created. With a date, the pet is born then
//            and your history since that day is loaded.
//   Examples: beast,a,arcade   |   beast,b,paper,2026-01-01
const engine = require("./runpet-engine.js");
const beast = require("./beast-generator.js");
const syncLib = require("./runpet-sync.js");

const DEFAULTS = { species: "beast", layout: "a", palette: "arcade", birth: null };
const GYM_KEYS = ["strength_training"]; // typeKeys that count as a gym session (to verify with real data)
const WIDGET_CHUNK_BUDGET = 6;           // history chunks per widget refresh (inside the app there is no limit)
const KEY_NAME = "garmin_personal_api_key";
const TOKEN_CACHE = "garmin_token_cache";
const BASE = "https://personal.connectapi.garmin.com";

// ---------- texts (es / en) ----------
const STRINGS = {
  en: { lv: "LV", xp: "XP", health: "HEALTH", streak: "STREAK", day: "DAY", days: "DAYS", kmWeek: "KM WEEK", loading: "LOADING", offline: "OFFLINE",
        mood: { happy: "HAPPY", worried: "WORRIED", sick: "SICK", critical: "CRITICAL", recovering: "RECOVERING", dead: "DEAD" }, dayLetters: "MTWTFSS",
        keyTitle: "Garmin key", keyMsg: "Paste your Personal API Key (it is stored in the iPhone Keychain).", save: "Save", cancel: "Cancel" },
  es: { lv: "NIV", xp: "XP", health: "SALUD", streak: "RACHA", day: "DIA", days: "DIAS", kmWeek: "KM SEMANA", loading: "CARGANDO", offline: "SIN RED",
        mood: { happy: "FELIZ", worried: "PREOCUPADO", sick: "ENFERMO", critical: "CRITICO", recovering: "RECUPERANDO", dead: "MUERTO" }, dayLetters: "LMXJVSD",
        keyTitle: "Clave de Garmin", keyMsg: "Pega tu Personal API Key (se guarda en el llavero del iPhone).", save: "Guardar", cancel: "Cancelar" }
};
const T = STRINGS[String(Device.language()).toLowerCase().startsWith("es") ? "es" : "en"];

// ---------- palettes (only the widget UI; the creature has its own colors) ----------
const PALETTES = {
  arcade: { bg: "#14182a", track: "#2a3050", label: "#9aa0c8", lv: "#ffd75e", xp: "#5ec6a0", streak: "#ff9f43", text: "#e8e8ff", today: "#ffd75e", gym: "#e8e8ff" },
  paper:  { bg: "#f4ecd8", track: "#d9cfb4", label: "#5d5d6b", lv: "#b13e53", xp: "#3b5dc9", streak: "#b13e53", text: "#1a1c2c", today: "#b13e53", gym: "#1a1c2c" }
};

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

// ---------- configuration ----------
function readConfig() {
  const c = Object.assign({}, DEFAULTS);
  if (args.widgetParameter) {
    const p = String(args.widgetParameter).split(",").map(s => s.trim().toLowerCase());
    if (p[0] === "beast") c.species = p[0];
    if (p[1] === "a" || p[1] === "b") c.layout = p[1];
    if (PALETTES[p[2]]) c.palette = p[2];
    if (syncLib.isValidDate(p[3])) c.birth = p[3];
  }
  return c;
}

// ---------- Garmin (Personal API) ----------
const fm = FileManager.local();
const CHECKPOINT_PATH = fm.joinPath(fm.documentsDirectory(), "runpet-checkpoint.json");
const store = {
  load() { try { return fm.fileExists(CHECKPOINT_PATH) ? JSON.parse(fm.readString(CHECKPOINT_PATH)) : null; } catch (e) { return null; } },
  save(o) { fm.writeString(CHECKPOINT_PATH, JSON.stringify(o)); }
};
function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function jwtExpMs(token) {
  try {
    let p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    while (p.length % 4) p += "=";
    const payload = JSON.parse(Data.fromBase64String(p).toRawString());
    return payload.exp ? payload.exp * 1000 : null;
  } catch (e) { return null; }
}
async function getKey() {
  if (Keychain.contains(KEY_NAME)) return Keychain.get(KEY_NAME);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = T.keyTitle;
  a.message = T.keyMsg;
  a.addSecureTextField("key");
  a.addAction(T.save);
  a.addCancelAction(T.cancel);
  if ((await a.present()) === -1) return null;
  const k = a.textFieldValue(0).trim();
  if (!k) return null;
  Keychain.set(KEY_NAME, k);
  return k;
}
async function getToken(key) {
  if (Keychain.contains(TOKEN_CACHE)) {
    try {
      const c = JSON.parse(Keychain.get(TOKEN_CACHE));
      if (c.exp - 600000 > Date.now()) return c.token;
    } catch (e) {}
  }
  const req = new Request(BASE + "/personalapitoken-service/personal-api/personal-api-key/token");
  req.method = "POST";
  req.headers = { "Authorization": "ApiKey " + key };
  const body = (await req.loadString()).trim();
  if (req.response.statusCode !== 200) throw new Error("token HTTP " + req.response.statusCode);
  let token = body;
  if (body.startsWith("{")) { const j = JSON.parse(body); token = j.access_token || j.token; }
  if (!token) throw new Error("response without token");
  Keychain.set(TOKEN_CACHE, JSON.stringify({ token: token, exp: jwtExpMs(token) || (Date.now() + 3600000) }));
  return token;
}
function makeFetchRange(key) {
  return async function fetchRange(from, to) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await getToken(key);
      const req = new Request(BASE + "/activitylist-service/activities/search/activities?startDate=" + from + "&endDate=" + to + "&limit=99");
      req.method = "GET";
      req.headers = { "Authorization": "Bearer " + token, "Accept": "application/json" };
      const text = await req.loadString();
      const st = req.response.statusCode;
      if (st === 401 || st === 403) { if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE); continue; }
      if (st !== 200) throw new Error("activities HTTP " + st);
      const list = JSON.parse(text);
      if (!Array.isArray(list)) throw new Error("unexpected response");
      return list;
    }
    throw new Error("not authorized");
  };
}

// ---------- drawing ----------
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
function drawCreature(ctx, pet, x, y, sc) {
  const grid = beast.build(pet.form, pet.tiers, pet.level);
  for (let j = 0; j < grid.length; j++) {
    let i = 0;
    while (i < grid[j].length) { // merge horizontal runs of the same color
      const c = grid[j][i];
      if (c === ".") { i++; continue; }
      let e = i;
      while (e < grid[j].length && grid[j][e] === c) e++;
      px(ctx, x + i * sc, y + j * sc, (e - i) * sc, sc, beast.PAL[c]);
      i = e;
    }
  }
}
function blocks(ctx, x, y, n, total, w, gap, h, col, off) {
  for (let i = 0; i < total; i++) px(ctx, x + i * (w + gap), y, w, h, i < n ? col : off);
}
function dumbbell(ctx, x, y, col) { // 16x6 icon
  px(ctx, x, y, 2, 6, col); px(ctx, x + 2, y + 2, 8, 2, col); px(ctx, x + 10, y, 2, 6, col);
}
function healthColor(h) { return h >= 67 ? "#7dffb0" : h >= 34 ? "#ffd75e" : "#ff6a5e"; }

function weekBars(ctx, P, week, x0, pitch, bw, base, maxH, letterY, letterScale) {
  const mx = Math.max(20, ...week.map(d => d.km));
  let todayIdx = -1;
  week.forEach((d, i) => { if (!d.future) todayIdx = i; });
  week.forEach((d, i) => {
    const x = x0 + i * pitch;
    const h = d.km ? Math.max(3, d.km / mx * maxH) : 2;
    px(ctx, x, base - h, bw, h, d.km ? (i === todayIdx ? P.today : P.xp) : P.track);
    if (d.gym) dumbbell(ctx, x + (bw - 12) / 2, base - h - 9, P.gym);
    drawText(ctx, T.dayLetters[i], x + bw / 2, letterY, letterScale, P.label, "c");
  });
}

function statusTag(ctx, P, data, x, y, align) {
  const tag = data.pending ? T.loading : (data.offline ? T.offline : null);
  if (tag) drawText(ctx, tag, x, y, 1, P.label, align);
}

function render(kind, cfg, data) {
  const P = PALETTES[cfg.palette], pet = data.pet;
  const size = kind === "small" ? [158, 158] : kind === "large" ? [338, 354] : [338, 158];
  const ctx = new DrawContext();
  ctx.size = new Size(size[0], size[1]);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  px(ctx, 0, 0, size[0], size[1], P.bg);
  const L = pet.level;
  const prog = L >= 50 ? 1 : Math.max(0, Math.min(1, (pet.xp - engine.xpForLevel(L)) / (engine.xpForLevel(L + 1) - engine.xpForLevel(L))));
  const hc = healthColor(pet.health), mood = T.mood[pet.mood] || "";
  const streakTxt = T.streak + " " + pet.streak + " " + (pet.streak === 1 ? T.day : T.days);
  const lvTxt = T.lv + " " + L;

  if (kind === "small") {
    drawCreature(ctx, pet, 23, 4, 4);
    drawText(ctx, lvTxt, 79, 119, 2, P.lv, "c");
    blocks(ctx, 19, 137, Math.round(pet.health / 10), 10, 10, 2, 5, hc, P.track);
    drawText(ctx, T.streak + " " + pet.streak, 79, 146, 1, P.streak, "c");
    statusTag(ctx, P, data, 6, 6, "l");
  } else if (kind === "medium" && cfg.layout === "a") {
    drawCreature(ctx, pet, 12, 24, 4);
    drawText(ctx, lvTxt, 140, 14, 3, P.lv);
    drawText(ctx, mood, 324, 18, 2, hc, "r", 120);
    drawText(ctx, T.xp, 140, 52, 2, P.label);
    px(ctx, 172, 53, 152, 10, P.track); px(ctx, 172, 53, Math.round(152 * prog), 10, P.xp);
    drawText(ctx, T.health, 140, 76, 2, P.label, "l", 76);
    blocks(ctx, 220, 77, Math.round(pet.health / 10), 10, 8, 2, 10, hc, P.track);
    drawText(ctx, streakTxt, 140, 100, 2, P.streak, "l", 184);
    drawText(ctx, data.weekTotal + " " + T.kmWeek, 140, 126, 2, P.text, "l", 184);
    statusTag(ctx, P, data, 324, 4, "r");
  } else if (kind === "medium") { // layout b
    drawCreature(ctx, pet, 10, 8, 3);
    drawText(ctx, lvTxt, 14, 96, 2, P.lv, "l", 90);
    drawText(ctx, T.streak + " " + pet.streak, 14, 116, 1, P.streak);
    blocks(ctx, 14, 134, Math.round(pet.health / 12.5), 8, 9, 2, 8, hc, P.track);
    drawText(ctx, String(data.weekTotal), 104, 12, 5, P.text);
    drawText(ctx, "KM", 104 + textWidth(String(data.weekTotal), 5) + 8, 28, 2, P.label);
    weekBars(ctx, P, data.week, 104, 30, 22, 126, 52, 133, 2);
    statusTag(ctx, P, data, 324, 4, "r");
  } else { // large
    drawCreature(ctx, pet, 14, 14, 5);
    drawText(ctx, lvTxt, 170, 20, 3, P.lv);
    drawText(ctx, mood, 324, 52, 2, hc, "r", 150);
    drawText(ctx, T.xp, 170, 76, 2, P.label);
    px(ctx, 202, 77, 122, 10, P.track); px(ctx, 202, 77, Math.round(122 * prog), 10, P.xp);
    drawText(ctx, T.health, 170, 100, 2, P.label, "l", 72);
    blocks(ctx, 244, 101, Math.round(pet.health / 10), 10, 6, 2, 10, hc, P.track);
    drawText(ctx, streakTxt, 170, 124, 2, P.streak, "l", 154);
    drawText(ctx, String(data.weekTotal), 14, 176, 4, P.text);
    drawText(ctx, T.kmWeek, 14 + textWidth(String(data.weekTotal), 4) + 8, 190, 2, P.label);
    weekBars(ctx, P, data.week, 20, 44, 32, 316, 100, 326, 2);
    statusTag(ctx, P, data, 324, 4, "r");
  }
  return ctx.getImage();
}

function buildWidget(kind, cfg, data) {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = render(kind, cfg, data);
  w.refreshAfterDate = new Date(Date.now() + (data.pending ? 15 : 30) * 60 * 1000);
  return w;
}
function errorWidget(message) {
  const w = new ListWidget();
  w.backgroundColor = new Color(PALETTES.arcade.bg);
  const t = w.addText("RUNPET\n" + message);
  t.textColor = new Color("#ff6a5e");
  t.font = Font.systemFont(11);
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  return w;
}

// ---------- run ----------
const cfg = readConfig();
let data = null, failure = null;
try {
  const key = await getKey();
  if (!key) throw new Error("No Garmin key. Run this script once inside Scriptable to save it.");
  data = await syncLib.sync({
    today: ymd(new Date()),
    birth: cfg.birth,
    fetchRange: makeFetchRange(key),
    store: store,
    budget: config.runsInWidget ? WIDGET_CHUNK_BUDGET : Infinity,
    gymKeys: GYM_KEYS
  });
} catch (e) {
  failure = String(e && e.message ? e.message : e);
  console.error(failure);
}
if (config.runsInWidget) {
  if (!data) Script.setWidget(errorWidget(failure));
  else {
    const kind = config.widgetFamily === "small" ? "small" : (config.widgetFamily === "large" ? "large" : "medium");
    Script.setWidget(buildWidget(kind, cfg, data));
  }
} else if (!data) {
  await errorWidget(failure).presentMedium();
} else {
  await buildWidget("small", cfg, data).presentSmall();
  await buildWidget("medium", cfg, data).presentMedium();
  await buildWidget("large", cfg, data).presentLarge();
}
Script.complete();
