// Weekly km: retro widget for Scriptable (iPhone). Garmin compatible.
// Reads this week's runs (Monday to Sunday) from the Garmin Personal API.
// The key is stored in the iPhone Keychain the first time you run the script inside Scriptable
// (the same key used by the other widgets and by garmin-token-test.js).
// Texts are in Spanish or English depending on the language of the iPhone.
//
// Widget Parameter (optional): "style,athlete,pose"
//   style:   arcade | gameboy | paper | neon   ("papel", the old name of paper, still works)
//   athlete: m (man) | f (woman)
//   pose:    1 | 2 | 3 | 4
//   Example: gameboy,f,3

const DEFAULTS = { style: "arcade", athlete: "m", pose: 1 };
const DEMO_DAYS = [8.2, 0, 6.1, 5.5, 0, 12.6, 0]; // Monday to Sunday, in km
const POSES = [0.12, 0.3, 0.55, 0.8];

const STYLES = {
  arcade: { bg: "#1a1c2c", bd: "#333c57", tx: "#f4f4f4", lb: "#ffcd75", un: "#ef7d57", on: "#a7f070", td: "#ffcd75", off: "#333c57", mu: "#94b0c2", shoe: "#f4f4f4", eye: "#1a1c2c", sk: "#f4b78e", skd: "#c98a63", gb: false },
  gameboy: { bg: "#9bbc0f", bd: "#306230", tx: "#0f380f", lb: "#306230", un: "#306230", on: "#306230", td: "#0f380f", off: "#8bac0f", mu: "#306230", shoe: "#0f380f", eye: "#9bbc0f", sk: "#0f380f", skd: "#306230", gb: true },
  paper: { bg: "#f4ecd8", bd: "#1a1c2c", tx: "#1a1c2c", lb: "#b13e53", un: "#b13e53", on: "#3b5dc9", td: "#b13e53", off: "#d9cfb4", mu: "#5d5d6b", shoe: "#1a1c2c", eye: "#1a1c2c", sk: "#f4b78e", skd: "#c98a63", gb: false },
  neon: { bg: "#1b0b2e", bd: "#ff2e97", tx: "#ffffff", lb: "#00e5ff", un: "#ff2e97", on: "#00e5ff", td: "#ff2e97", off: "#43246b", mu: "#b39ddb", shoe: "#ffffff", eye: "#1b0b2e", sk: "#f4b78e", skd: "#c98a63", gb: false }
};
const ATHLETES = {
  m: { hair: "#38271f", band: "#b13e53", top: "#ef7d57", topd: "#b5532f", bo: "#3b5dc9" },
  f: { hair: "#7a4a2b", band: "#ffcd75", top: "#41a6f6", topd: "#2d73b3", bo: "#5d275d" }
};

// 5x7 pixel font (drawn with rectangles, no fonts needed)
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
  " ": ["...", "...", "...", "...", "...", "...", "..."],
  "K": ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  "M": ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  "S": [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  "E": ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  "A": [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  "N": ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"],
  "L": ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  "X": ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  "J": ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  "V": ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  "D": ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  "I": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "#####"],
  "O": [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "R": ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  "T": ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  "U": ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  "F": ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  "W": ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"]
};

// ---------- texts (es / en); drawn texts can only use letters of the pixel font ----------
const STRINGS = {
  en: { week: "WEEK", noData: "NO DATA", last4: "LAST 4 WEEKS", weekShort: "W", dayLetters: "MTWTFSS",
        keyTitle: "Garmin key", keyMsg: "Paste your Personal API Key (it is stored in the iPhone Keychain).", keyField: "key", save: "Save", cancel: "Cancel" },
  es: { week: "SEMANA", noData: "SIN DATOS", last4: "ULTIMAS 4 SEMANAS", weekShort: "S", dayLetters: "LMXJVSD",
        keyTitle: "Clave de Garmin", keyMsg: "Pega tu Personal API Key (se guarda en el llavero del iPhone).", keyField: "clave", save: "Guardar", cancel: "Cancelar" }
};
const T = STRINGS[String(Device.language()).toLowerCase().startsWith("es") ? "es" : "en"];

// ---------- configuration ----------
function readConfig() {
  const c = Object.assign({}, DEFAULTS);
  if (args.widgetParameter) {
    const p = String(args.widgetParameter).split(",").map(s => s.trim().toLowerCase());
    if (p[0] === "papel") p[0] = "paper"; // old name
    if (STYLES[p[0]]) c.style = p[0];
    if (p[1] === "m" || p[1] === "f") c.athlete = p[1];
    const n = parseInt(p[2], 10);
    if (n >= 1 && n <= 4) c.pose = n;
  }
  return c;
}

// ---------- Garmin data (Personal API) ----------
const USE_DEMO = false; // true = made-up data instead of Garmin
const KEY_NAME = "garmin_personal_api_key";   // the same key garmin-token-test.js uses
const TOKEN_CACHE = "garmin_token_cache";
const BASE = "https://personal.connectapi.garmin.com";
const fm = FileManager.local();
const CACHE_PATH = fm.joinPath(fm.documentsDirectory(), "weekly-km-cache.json");

function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
function weekRange() {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const from4 = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 21);
  return {
    from: ymd(monday),
    to: ymd(sunday),
    from4: ymd(from4),
    mondayUTC4: Date.UTC(monday.getFullYear(), monday.getMonth(), monday.getDate() - 21)
  };
}
function jwtExpMs(token) {
  try {
    let p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    while (p.length % 4) p += "=";
    const payload = JSON.parse(Data.fromBase64String(p).toRawString());
    return payload.exp ? payload.exp * 1000 : null;
  } catch (e) {
    return null;
  }
}
async function getKey() {
  if (Keychain.contains(KEY_NAME)) return Keychain.get(KEY_NAME);
  if (config.runsInWidget) return null;
  const a = new Alert();
  a.title = T.keyTitle;
  a.message = T.keyMsg;
  a.addSecureTextField(T.keyField);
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
  if (body.startsWith("{")) {
    const j = JSON.parse(body);
    token = j.access_token || j.token;
  }
  if (!token) throw new Error("response without token");
  const exp = jwtExpMs(token) || (Date.now() + 3600000);
  Keychain.set(TOKEN_CACHE, JSON.stringify({ token: token, exp: exp }));
  return token;
}
async function fetchWeek(key) {
  const w = weekRange();
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getToken(key);
    const url = BASE + "/activitylist-service/activities/search/activities?activityType=running&startDate=" + w.from4 + "&endDate=" + w.to + "&limit=99";
    const req = new Request(url);
    req.method = "GET";
    req.headers = { "Authorization": "Bearer " + token, "Accept": "application/json" };
    const text = await req.loadString();
    const st = req.response.statusCode;
    if (st === 401 || st === 403) {
      if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE);
      continue;
    }
    if (st !== 200) throw new Error("activities HTTP " + st);
    const list = JSON.parse(text);
    if (!Array.isArray(list)) throw new Error("unexpected response");
    const days = [0, 0, 0, 0, 0, 0, 0];
    const weeks = [0, 0, 0, 0];
    for (const a of list) {
      const d = String(a.startTimeLocal || "").slice(0, 10);
      if (d < w.from4 || d > w.to) continue;
      const p = d.split("-").map(Number);
      const km = (a.distance || 0) / 1000;
      if (d >= w.from) {
        days[(new Date(p[0], p[1] - 1, p[2]).getDay() + 6) % 7] += km;
      }
      const wi = Math.floor((Date.UTC(p[0], p[1] - 1, p[2]) - w.mondayUTC4) / (7 * 86400000));
      if (wi >= 0 && wi < 4) weeks[wi] += km;
    }
    return { days: days, weeks: weeks };
  }
  throw new Error("not authorized");
}
async function getWeekData() {
  if (USE_DEMO) {
    return { days: DEMO_DAYS.slice(), weeks: [48.2, 61.5, 55.0, DEMO_DAYS.reduce((a, b) => a + b, 0)], ok: true };
  }
  const w = weekRange();
  try {
    const key = await getKey();
    if (!key) throw new Error("no key");
    const res = await fetchWeek(key);
    fm.writeString(CACHE_PATH, JSON.stringify({ week: w.from, days: res.days, weeks: res.weeks }));
    return { days: res.days, weeks: res.weeks, ok: true };
  } catch (e) {
    console.error(String(e));
    try {
      if (fm.fileExists(CACHE_PATH)) {
        const c = JSON.parse(fm.readString(CACHE_PATH));
        if (c.week === w.from) {
          return { days: c.days, weeks: c.weeks || [0, 0, 0, c.days.reduce((a, b) => a + b, 0)], ok: true, stale: true };
        }
      }
    } catch (e2) {}
    return { days: [0, 0, 0, 0, 0, 0, 0], weeks: [0, 0, 0, 0], ok: false };
  }
}

// ---------- pixel art runner ----------
const GW = 26, GH = 26;
function newGrid() {
  const g = [];
  for (let y = 0; y < GH; y++) g.push(new Array(GW).fill(null));
  return g;
}
function put(g, x, y, c) {
  x = Math.round(x); y = Math.round(y);
  if (x >= 0 && x < GW && y >= 0 && y < GH) g[y][x] = c;
}
function blk(g, x, y, t, c) {
  for (let i = 0; i < t; i++) for (let j = 0; j < t; j++) put(g, x + i, y + j, c);
}
function line(g, x0, y0, x1, y1, t, c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let e = dx + dy, n = 0;
  while (n++ < 80) {
    blk(g, x0, y0, t, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * e;
    if (e2 >= dy) { e += dy; x0 += sx; }
    if (e2 <= dx) { e += dx; y0 += sy; }
  }
}
function dir(a, l) { return [Math.sin(a) * l, Math.cos(a) * l]; }
function leg(hip, phi) {
  const a = 0.85 * Math.sin(phi);
  const k = 0.25 + 1.25 * Math.max(0, Math.cos(phi));
  const d1 = dir(a, 5.5);
  const kn = [hip[0] + d1[0], hip[1] + d1[1]];
  const d2 = dir(a - k, 5.5);
  return { hip: hip, kn: kn, an: [kn[0] + d2[0], kn[1] + d2[1]] };
}
function arm(sh, u) {
  const d1 = dir(u, 4);
  const el = [sh[0] + d1[0], sh[1] + d1[1]];
  const d2 = dir(u + 1.75, 4);
  return { sh: sh, el: el, ha: [el[0] + d2[0], el[1] + d2[1]] };
}
function spriteColors(styleKey, ath) {
  const S = STYLES[styleKey], P = ATHLETES[ath];
  if (S.gb) {
    return { hair: "#0f380f", band: "#306230", top: "#306230", topd: "#306230", bo: "#0f380f", sk: S.sk, skd: S.skd, shoe: S.shoe, eye: S.eye };
  }
  return { hair: P.hair, band: P.band, top: P.top, topd: P.topd, bo: P.bo, sk: S.sk, skd: S.skd, shoe: S.shoe, eye: S.eye };
}
function runnerGrid(ph, gen, C) {
  const phi = ph * Math.PI * 2, lean = 0.3;
  let hip = [11, 12];
  let sh = [hip[0] + Math.sin(lean) * 7, hip[1] - Math.cos(lean) * 7];
  const A = leg(hip, phi), B = leg(hip, phi + Math.PI);
  const dy = 23 - Math.max(A.an[1], B.an[1]);
  const sf = p => [p[0], p[1] + dy];
  hip = sf(hip); sh = sf(sh);
  [A, B].forEach(l => { l.hip = sf(l.hip); l.kn = sf(l.kn); l.an = sf(l.an); });
  const nA = arm(sh, -0.95 * Math.sin(phi)), fA = arm(sh, 0.95 * Math.sin(phi));
  const g = newGrid();
  line(g, fA.sh[0], fA.sh[1] + 1, fA.el[0], fA.el[1] + 1, 2, C.topd);
  line(g, fA.el[0], fA.el[1] + 1, fA.ha[0], fA.ha[1] + 1, 2, C.skd);
  line(g, B.hip[0], B.hip[1], B.kn[0], B.kn[1], 2, C.skd);
  line(g, B.kn[0], B.kn[1], B.an[0], B.an[1], 2, C.skd);
  line(g, B.an[0], B.an[1] + 1, B.an[0] + 2, B.an[1] + 1, 2, C.shoe);
  line(g, hip[0], hip[1], sh[0], sh[1], 3, C.top);
  blk(g, hip[0] - 1, hip[1] - 1, 4, C.bo);
  const hx = Math.round(sh[0]) - 1, hy = Math.round(sh[1]) - 5;
  for (let i = 0; i < 4; i++) {
    put(g, hx + i, hy, C.hair);
    put(g, hx + i, hy + 1, gen === "m" ? C.band : C.hair);
    put(g, hx + i, hy + 2, C.sk);
    put(g, hx + i, hy + 3, C.sk);
  }
  put(g, hx, hy + 2, C.hair);
  put(g, hx + 3, hy + 2, C.eye);
  if (gen === "m") {
    put(g, hx - 1, hy + 1, C.band);
    put(g, hx - 2, hy + 2, C.band);
  } else {
    const sw = Math.round(Math.sin(phi * 2));
    put(g, hx - 1, hy + 1, C.band);
    put(g, hx - 2, hy + 1 + (sw > 0 ? 1 : 0), C.hair);
    put(g, hx - 3, hy + 2 + sw, C.hair);
    put(g, hx - 3, hy + 3 + sw, C.hair);
    put(g, hx - 2, hy + 3 + sw, C.hair);
  }
  line(g, A.hip[0], A.hip[1], A.kn[0], A.kn[1], 2, C.sk);
  line(g, A.kn[0], A.kn[1], A.an[0], A.an[1], 2, C.sk);
  line(g, A.an[0], A.an[1] + 1, A.an[0] + 2, A.an[1] + 1, 2, C.shoe);
  line(g, nA.sh[0], nA.sh[1], nA.el[0], nA.el[1], 2, C.top);
  line(g, nA.el[0], nA.el[1], nA.ha[0], nA.ha[1], 2, C.sk);
  return g;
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
function drawText(ctx, t, x, y, s, col) {
  for (const ch of t) {
    const g = GL[ch];
    for (let r = 0; r < 7; r++) {
      for (let q = 0; q < g[r].length; q++) {
        if (g[r][q] === "#") px(ctx, x + q * s, y + r * s, s, s, col);
      }
    }
    x += (g[0].length + 1) * s;
  }
}
function drawSprite(ctx, g, p, ox, oy) {
  for (let y = 0; y < GH; y++) {
    for (let x = 0; x < GW; x++) {
      if (g[y][x]) px(ctx, ox + x * p, oy + y * p, p, p, g[y][x]);
    }
  }
}
function drawBars(ctx, S, days, today, x0, pitch, bw, yb, maxH, ls, vals) {
  const mx = Math.max(10, Math.max.apply(null, days));
  for (let i = 0; i < 7; i++) {
    const d = days[i];
    const h = d > 0 ? Math.max(4, Math.round(d / mx * maxH)) : 3;
    const col = i === today ? S.td : (i < today && d > 0 ? S.on : S.off);
    const x = x0 + i * pitch;
    px(ctx, x, yb - h, bw, h, col);
    if (vals && d > 0) {
      const t = String(Math.round(d));
      drawText(ctx, t, x + (bw - textWidth(t, ls)) / 2, yb - h - 16, ls, i === today ? S.lb : S.mu);
    }
    const lw = textWidth(T.dayLetters[i], ls);
    drawText(ctx, T.dayLetters[i], x + (bw - lw) / 2, yb + 6, ls, i === today ? S.lb : S.mu);
  }
}
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const n = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - n);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 86400000 + 1) / 7);
}
function render(kind, cfg, data) {
  const rawDays = data.days;
  const S = STYLES[cfg.style];
  const C = spriteColors(cfg.style, cfg.athlete);
  const grid = runnerGrid(POSES[cfg.pose - 1], cfg.athlete, C);
  const today = (new Date().getDay() + 6) % 7;
  const days = rawDays.map((v, i) => (i > today ? 0 : v));
  const total = days.reduce((a, b) => a + b, 0);
  const TOT = total.toFixed(1);
  const W = kind === "small" ? 158 : 338, H = kind === "large" ? 354 : 158;

  const ctx = new DrawContext();
  ctx.size = new Size(W, H);
  ctx.opaque = true;
  ctx.respectScreenScale = true;
  ctx.setTextAlignedLeft();
  px(ctx, 0, 0, W, H, S.bg);

  if (kind === "small") {
    drawText(ctx, data.ok ? T.week : T.noData, 12, 12, 2, S.lb);
    drawText(ctx, TOT, 12, 32, 4, S.tx);
    drawText(ctx, "KM", 12, 64, 2, S.un);
    drawSprite(ctx, grid, 2, 100, 4);
    drawBars(ctx, S, days, today, 16, 19, 13, 126, 38, 2);
  } else if (kind === "medium") {
    drawText(ctx, data.ok ? T.week + " " + isoWeek(new Date()) : T.noData, 16, 12, 2, S.lb);
    drawText(ctx, TOT, 16, 32, 6, S.tx);
    drawText(ctx, "KM", 16 + textWidth(TOT, 6) + 10, 32 + 21, 3, S.un);
    drawSprite(ctx, grid, 3, 244, 2);
    drawBars(ctx, S, days, today, 22, 44, 32, 128, 40, 2);
  } else {
    const wk = (data.weeks || [0, 0, 0, 0]).slice();
    wk[3] = total;
    const now = new Date();
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    drawText(ctx, data.ok ? T.week + " " + isoWeek(now) : T.noData, 16, 14, 2, S.lb);
    drawText(ctx, TOT, 16, 34, 7, S.tx);
    drawText(ctx, "KM", 16 + textWidth(TOT, 7) + 8, 34 + 28, 3, S.un);
    drawSprite(ctx, grid, 5, 200, 6);
    drawBars(ctx, S, days, today, 22, 44, 32, 224, 70, 2, true);
    px(ctx, 16, 250, 306, 2, S.off);
    drawText(ctx, T.last4, 16, 260, 2, S.lb);
    const wmax = Math.max(10, Math.max.apply(null, wk));
    for (let i = 0; i < 4; i++) {
      const y = 284 + i * 16;
      const wn = isoWeek(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() - 7 * (3 - i)));
      const len = Math.max(3, Math.round(wk[i] / wmax * 190));
      drawText(ctx, T.weekShort + wn, 16, y - 2, 2, i === 3 ? S.lb : S.mu);
      px(ctx, 62, y, len, 10, i === 3 ? S.td : S.on);
      drawText(ctx, wk[i].toFixed(1), 62 + len + 8, y - 2, 2, i === 3 ? S.tx : S.mu);
    }
  }

  const path = new Path();
  path.addRoundedRect(new Rect(1.5, 1.5, W - 3, H - 3), 24, 24);
  ctx.addPath(path);
  ctx.setStrokeColor(new Color(S.bd));
  ctx.setLineWidth(3);
  ctx.strokePath();
  return ctx.getImage();
}

function buildWidget(kind, cfg, data) {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = render(kind, cfg, data);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  return w;
}

// ---------- run ----------
const cfg = readConfig();
const data = await getWeekData();
if (config.runsInWidget) {
  const kind = config.widgetFamily === "small" ? "small" : (config.widgetFamily === "large" ? "large" : "medium");
  Script.setWidget(buildWidget(kind, cfg, data));
} else {
  await buildWidget("small", cfg, data).presentSmall();
  await buildWidget("medium", cfg, data).presentMedium();
  await buildWidget("large", cfg, data).presentLarge();
}
Script.complete();
