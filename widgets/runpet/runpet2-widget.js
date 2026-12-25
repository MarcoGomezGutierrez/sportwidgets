// Runpet v2 widget (Scriptable adapter): reads Garmin, advances the pet from a stored checkpoint and draws the widget.
// This file only works inside Scriptable. It is combined with the other modules into the single file `runpet2.js`
// by `node tools/build-runpet.js --v2`. The layouts live in runpet-ui.js (shared with the computer preview).
//
// Widget Parameter (optional): "layout,palette,birth"
//   layout:  a | b | c, three designs for every size (small, medium, large): a = the pet is the protagonist, b = a different arrangement
//            with the weekly chart (medium and large) or a mini chart (small) whose bars measure effort, c = like b but the bars measure km
//            (a day without km, like yoga, has no bar, only its icons)
//   palette: arcade | paper | retro | neon
//   birth:   YYYY-MM-DD, or "first". By default the pet is born the day it is created. With a date the pet is born then and
//            your history since that day is loaded. With "first" it is born on the day of your first Garmin activity.
//   Examples: a,arcade   |   b,paper,2026-01-01   |   a,arcade,first
// First run with a long history: run the script inside Scriptable once (no time limit); the widget then only adds new days.
const syncLib = require("./runpet-sync2.js");
const ui = require("./runpet-ui.js");
const limiterLib = require("./runpet-limiter.js");

const DEFAULTS = { layout: "a", palette: "arcade", birth: null };
const WIDGET_CHUNK_BUDGET = 6;           // history chunks per widget refresh (each chunk is about 2 requests)
// Garmin publishes no request limits, so requests are queued: a gap between them, a budget per run and per hour (shared by every
// run) and, after an HTTP 429, a pause of at least one hour. A long history loads little by little over several runs.
// Steady pace: one request every 1.5 s = 40 per minute, never a burst (about 40 requests per minute for several minutes did not trigger
// HTTP 429, 150 in a few minutes did). Inside Scriptable a run has no budget, so the whole history loads in one go (about a minute for
// ten years). A widget run lasts about 30 s, so it does at most 12 requests and the history finishes over a few refreshes.
const MAX_PER_RUN = config.runsInWidget ? 12 : Infinity;
const MAX_PER_HOUR = 300;                // safety net shared by all runs; normal days use about 4 per hour
const KEY_NAME = "garmin_personal_api_key";
const TOKEN_CACHE = "garmin_token_cache";
const BASE = "https://personal.connectapi.garmin.com";
const LANG = Device.language();

const TXT = {
  en: { keyTitle: "Garmin key", keyMsg: "Paste your Personal API Key (it is stored in the iPhone Keychain).", save: "Save", cancel: "Cancel", keyRejected: "Garmin rejected the key (wrong or expired). It was removed: run the script again to enter a new one.",
          birthTitle: "Load your history?", birthMsg: "RunPet can read your whole Garmin history so the pet starts where your training really is. Otherwise a new pet is born today at level 1.", birthYes: "Load my history (recommended)", birthNo: "Start today" },
  es: { keyTitle: "Clave de Garmin", keyMsg: "Pega tu Personal API Key (se guarda en el llavero del iPhone).", save: "Guardar", cancel: "Cancelar", keyRejected: "Garmin rechazo la clave (incorrecta o caducada). Se ha borrado: ejecuta el script otra vez para poner una nueva.",
          birthTitle: "Cargar tu historial?", birthMsg: "RunPet puede leer todo tu historial de Garmin para que la mascota empiece donde esta tu entrenamiento de verdad. Si no, nace una nueva hoy en el nivel 1.", birthYes: "Cargar mi historial (recomendado)", birthNo: "Empezar hoy" }
};
const T = TXT[String(LANG).toLowerCase().startsWith("es") ? "es" : "en"];

function readConfig() {
  const c = Object.assign({}, DEFAULTS);
  if (args.widgetParameter) {
    let p = String(args.widgetParameter).split(",").map(s => s.trim().toLowerCase());
    if (p[0] === "beast") p = p.slice(1); // v1 Parameters started with the species
    if (p[0] === "a" || p[0] === "b" || p[0] === "c") c.layout = p[0];
    if (ui.PALETTES[p[1]]) c.palette = p[1];
    if (p[2] === "first" || syncLib.isValidDate(p[2])) c.birth = p[2];
  }
  return c;
}

// ---------- storage ----------
const fm = FileManager.local();
const CHECKPOINT_PATH = fm.joinPath(fm.documentsDirectory(), "runpet2-checkpoint.json");
const store = {
  load() { try { return fm.fileExists(CHECKPOINT_PATH) ? JSON.parse(fm.readString(CHECKPOINT_PATH)) : null; } catch (e) { return null; } },
  save(o) { fm.writeString(CHECKPOINT_PATH, JSON.stringify(o)); }
};
const SETTINGS_PATH = fm.joinPath(fm.documentsDirectory(), "runpet2-settings.json");
const settings = {
  load() { try { return fm.fileExists(SETTINGS_PATH) ? JSON.parse(fm.readString(SETTINGS_PATH)) : {}; } catch (e) { return {}; } },
  save(o) { fm.writeString(SETTINGS_PATH, JSON.stringify(o)); }
};
const REQUEST_LOG_PATH = fm.joinPath(fm.documentsDirectory(), "runpet2-requests.json");
const limiter = limiterLib.createLimiter({
  log: {
    load() { try { return fm.fileExists(REQUEST_LOG_PATH) ? JSON.parse(fm.readString(REQUEST_LOG_PATH)) : null; } catch (e) { return null; } },
    save(o) { fm.writeString(REQUEST_LOG_PATH, JSON.stringify(o)); }
  },
  maxPerRun: MAX_PER_RUN, maxPerHour: MAX_PER_HOUR, minGapMs: 1500,
  sleep: ms => new Promise(r => Timer.schedule(ms, false, r))
});
function httpError(req, what) {
  const e = new Error("HTTP " + req.response.statusCode + " " + what);
  e.status = req.response.statusCode;
  const h = req.response.headers || {};
  e.retryAfter = Number(h["Retry-After"] || h["retry-after"]) || 0;
  return e;
}
function pad2(n) { return String(n).padStart(2, "0"); }
function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }

// ---------- Garmin (Personal API) ----------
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
const requestToken = limiter.wrap(async function (key) {
  const req = new Request(BASE + "/personalapitoken-service/personal-api/personal-api-key/token");
  req.method = "POST";
  req.headers = { "Authorization": "ApiKey " + key };
  const body = (await req.loadString()).trim();
  if (req.response.statusCode !== 200) throw httpError(req, "token");
  return body;
});
async function getToken(key) {
  if (Keychain.contains(TOKEN_CACHE)) {
    try {
      const c = JSON.parse(Keychain.get(TOKEN_CACHE));
      if (c.exp - 600000 > Date.now()) return c.token;
    } catch (e) {}
  }
  const body = await requestToken(key);
  let token = body;
  if (body.startsWith("{")) { const j = JSON.parse(body); token = j.access_token || j.token; }
  if (!token) throw new Error("response without token");
  Keychain.set(TOKEN_CACHE, JSON.stringify({ token: token, exp: jwtExpMs(token) || (Date.now() + 3600000) }));
  return token;
}
function makeGet(key) {
  // every request waits its turn in the queue; an expired token is renewed once, any other error is reported as it is (no retries)
  const fetchOnce = limiter.wrap(async function (path, token) {
    const req = new Request(BASE + path);
    req.method = "GET";
    req.headers = { "Authorization": "Bearer " + token, "Accept": "application/json" };
    const text = await req.loadString();
    const st = req.response.statusCode;
    if (st !== 200) throw httpError(req, path.split("?")[0]);
    return JSON.parse(text);
  });
  return async function get(path) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await getToken(key);
      try { return await fetchOnce(path, token); } catch (e) {
        if ((e.status === 401 || e.status === 403) && attempt === 0) { if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE); continue; }
        throw e;
      }
    }
    throw new Error("not authorized");
  };
}

// ---------- widget ----------
function buildWidget(kind, cfg, data) {
  const w = new ListWidget();
  w.setPadding(0, 0, 0, 0);
  w.backgroundImage = ui.render(kind, cfg, data, LANG);
  w.refreshAfterDate = new Date(Date.now() + (data.pending ? 15 : 30) * 60 * 1000);
  return w;
}
function errorWidget(message) {
  const w = new ListWidget();
  w.backgroundColor = new Color(ui.PALETTES.arcade.bg);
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
  // Running inside Scriptable there is no widget Parameter, so ask ONCE (when the pet is new) whether to load the Garmin history.
  if (!config.runsInWidget && !cfg.birth) {
    const st = settings.load();
    const cp = store.load();
    const young = !cp || !cp.birth || cp.birth >= ymd(new Date(Date.now() - 30 * 86400000));
    if (!st.birthAsked && young) {
      const a = new Alert();
      a.title = T.birthTitle;
      a.message = T.birthMsg;
      a.addAction(T.birthYes);
      a.addCancelAction(T.birthNo);
      if ((await a.presentAlert()) === 0) cfg.birth = "first";
      st.birthAsked = true;
      settings.save(st);
    }
  }
  const get = makeGet(key);
  data = await syncLib.sync({
    today: ymd(new Date()),
    birth: cfg.birth,
    fetchRange: (from, to) => get("/activitylist-service/activities/search/activities?startDate=" + from + "&endDate=" + to + "&limit=99"),
    fetchAsc: (from, limit) => get("/activitylist-service/activities/search/activities?startDate=" + from + "&sortOrder=asc&limit=" + limit),
    fetchSleep: (from, to) => get("/sleep-service/sleep/dailySleepSummariesByDate?startDate=" + from + "&endDate=" + to),
    fetchZones: () => get("/biometric-service/heartRateZones/v2"),
    store: store,
    budget: config.runsInWidget ? WIDGET_CHUNK_BUDGET : Infinity
  });
} catch (e) {
  failure = String(e && e.message ? e.message : e);
  console.error(failure);
  // Garmin rejected the key (wrong or expired): forget it so running the script inside Scriptable asks for a new one
  if (!config.runsInWidget && (e.status === 401 || e.status === 403) && /token/.test(failure)) {
    if (Keychain.contains(KEY_NAME)) Keychain.remove(KEY_NAME);
    if (Keychain.contains(TOKEN_CACHE)) Keychain.remove(TOKEN_CACHE);
    failure = T.keyRejected;
  }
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
