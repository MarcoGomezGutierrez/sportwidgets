// SportWidgets installer (runs inside Scriptable). It is the only file people download: it installs and updates every widget,
// stores the Garmin key in the Keychain, builds the widget Parameter and opens the previews.
// Built into dist/SportWidgets.js and dist/SportWidgets.scriptable by tools/build-release.js.
const { sha256 } = require("./sha256.js");
const limiterLib = require("./runpet-limiter.js");

const VERSION = "__VERSION__";
const REPO = "__REPO__";
const GUIDE_REF = "__GUIDE_REF__";
const SCHEMA = 1;                                // manifest format this installer understands
const RELEASES = "https://github.com/" + REPO + "/releases";
const KEY_PAGE = "https://connect.garmin.com/app/settings/personalApiToken";
const API = "https://personal.connectapi.garmin.com";
const KEY_NAME = "garmin_personal_api_key";      // same Keychain entries as the widgets
const TOKEN_CACHE = "garmin_token_cache";
const ES = String(Device.language()).toLowerCase().startsWith("es");
const LANG = ES ? "es" : "en";
const GUIDE = "https://github.com/" + REPO + "/blob/" + GUIDE_REF + "/docs/install/" + LANG + ".md";
const tr = (es, en) => ES ? es : en;

// ---------- dialogs ----------
// Shows a list of actions [{ label, destructive }] and returns the chosen item, or null when cancelled.
async function choose(title, message, items, cancel) {
  const a = new Alert();
  a.title = title;
  if (message) a.message = message;
  for (const it of items) it.destructive ? a.addDestructiveAction(it.label) : a.addAction(it.label);
  a.addCancelAction(cancel || tr("Cancelar", "Cancel"));
  const i = await a.presentAlert();
  return i < 0 ? null : items[i];
}
async function say(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("OK");
  await a.presentAlert();
}
async function confirm(title, message, yes, destructive) {
  return (await choose(title, message, [{ label: yes, destructive: destructive }])) !== null;
}

// ---------- files ----------
const local = FileManager.local();
const STATE_PATH = local.joinPath(local.documentsDirectory(), "sportwidgets-state.json");
const REQUEST_LOG_PATH = local.joinPath(local.documentsDirectory(), "runpet2-requests.json"); // shared with the runpet widget
function readJson(path) { try { return local.fileExists(path) ? JSON.parse(local.readString(path)) : null; } catch (e) { return null; } }

// The widgets are written next to this script, wherever Scriptable keeps it (iCloud Drive or the iPhone).
function scriptsFolder() {
  const self = module.filename;
  let fm = local;
  try { const cloud = FileManager.iCloud(); if (cloud.isFileStoredIniCloud(self)) fm = cloud; } catch (e) {}
  return { fm: fm, self: self, dir: self.slice(0, self.lastIndexOf("/")) };
}
const pathOf = (folder, widget) => folder.fm.joinPath(folder.dir, widget.scriptName + ".js");
function installed() { // widgets whose script still exists, with the state of the last installation
  const state = readJson(STATE_PATH), folder = scriptsFolder();
  const widgets = state && state.manifest ? state.manifest.widgets.filter(w => folder.fm.fileExists(pathOf(folder, w))) : [];
  return { version: state && state.manifest ? state.manifest.version : null, widgets: widgets };
}

// ---------- downloads (GitHub releases) ----------
async function download(url) {
  const req = new Request(url);
  req.timeoutInterval = 30;
  const data = await req.load();
  if (req.response.statusCode !== 200) throw new Error("HTTP " + req.response.statusCode + " " + url.split("/").pop());
  return data;
}
async function fetchManifest() {
  const m = JSON.parse((await download(RELEASES + "/latest/download/manifest.json")).toRawString("UTF-8"));
  if (m.schema !== SCHEMA) throw new Error(tr("Esta versión del instalador es antigua. Descarga de nuevo SportWidgets desde la guía.", "This installer is too old. Download SportWidgets again from the guide."));
  for (const f of m.widgets.concat([m.installer])) {
    if (!/^[\w.-]+\.js$/.test(f.file) || !/^[\w .-]+$/.test(f.scriptName) || !/^[0-9a-f]{64}$/.test(f.sha256)) throw new Error("bad manifest");
  }
  if (!/^v[\w.-]+$/.test(m.tag)) throw new Error("bad manifest");
  return m;
}
async function downloadChecked(manifest, item) {
  const data = await download(RELEASES + "/download/" + manifest.tag + "/" + item.file);
  if (sha256(data.getBytes()) !== item.sha256) throw new Error(tr("Archivo incompleto: ", "Incomplete file: ") + item.file);
  return data;
}

// Downloads and checks everything first and only then writes, so a bad connection never leaves half an installation.
async function installOrUpdate() {
  let m;
  try { m = await fetchManifest(); } catch (e) {
    await say(tr("No se pudo comprobar la versión", "Could not check the version"), errorText(e));
    return false;
  }
  const now = installed();
  const current = now.version === m.version && now.widgets.length === m.widgets.length;
  const list = m.widgets.map(w => "- " + w.title[LANG]).join("\n");
  const title = current ? tr("Ya tienes la última versión", "You have the latest version") : (now.version ? tr("Actualizar a ", "Update to ") : tr("Instalar ", "Install ")) + m.version;
  const message = list + "\n\n" + tr("Tu clave y tu mascota se conservan. Si has modificado estos scripts a mano, se perderán los cambios.", "Your key and your pet are kept. Changes you made by hand to these scripts will be lost.");
  if (!(await confirm(title, message, current ? tr("Reinstalar", "Reinstall") : (now.version ? tr("Actualizar", "Update") : tr("Instalar", "Install"))))) return false;
  try {
    const folder = scriptsFolder(), files = [];
    for (const w of m.widgets) files.push({ path: pathOf(folder, w), data: await downloadChecked(m, w) });
    if (m.version !== VERSION) files.push({ path: folder.self, data: await downloadChecked(m, m.installer) });
    for (const f of files) folder.fm.write(f.path, f.data);
    local.writeString(STATE_PATH, JSON.stringify({ manifest: m }));
  } catch (e) {
    await say(tr("No se ha instalado", "Not installed"), errorText(e));
    return false;
  }
  await say(tr("Instalado", "Installed"), list + "\n\n" + tr("Versión ", "Version ") + m.version);
  return true;
}
function errorText(e) { return String(e && e.message ? e.message : e); }

// ---------- Garmin key ----------
const limiter = limiterLib.createLimiter({
  log: { load: () => readJson(REQUEST_LOG_PATH), save: o => local.writeString(REQUEST_LOG_PATH, JSON.stringify(o)) },
  maxPerRun: 10, maxPerHour: 300, minGapMs: 1500,
  sleep: ms => new Promise(r => Timer.schedule(ms, false, r))
});
const requestToken = limiter.wrap(async function (key) {
  const req = new Request(API + "/personalapitoken-service/personal-api/personal-api-key/token");
  req.method = "POST";
  req.timeoutInterval = 30;
  req.headers = { "Authorization": "ApiKey " + key };
  const body = (await req.loadString()).trim();
  const status = req.response.statusCode;
  if (status !== 200) {
    const e = new Error("HTTP " + status), h = req.response.headers || {};
    e.status = status;
    e.retryAfter = Number(h["Retry-After"] || h["retry-after"]) || 0;
    throw e;
  }
  return body;
});
// Asks for a token with this key: "ok", "rejected" (wrong or expired key) or an error text. Never retries.
async function checkKey(key) {
  let token;
  try { token = await requestToken(key); } catch (e) { return e.status === 400 || e.status === 401 || e.status === 403 ? "rejected" : errorText(e); }
  if (token.startsWith("{")) { try { const j = JSON.parse(token); token = j.access_token || j.token; } catch (e) { token = null; } }
  if (!token) return tr("Respuesta inesperada de Garmin", "Unexpected answer from Garmin");
  let exp = null; // the widgets reuse this token, so checking the key does not cost an extra request
  try {
    let p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    while (p.length % 4) p += "=";
    exp = JSON.parse(Data.fromBase64String(p).toRawString("UTF-8")).exp * 1000;
  } catch (e) {}
  Keychain.set(TOKEN_CACHE, JSON.stringify({ token: token, exp: exp || Date.now() + 3600000 }));
  return "ok";
}
const forget = name => { if (Keychain.contains(name)) Keychain.remove(name); };
async function setupKey() {
  const step = await choose(tr("Clave de Garmin", "Garmin key"),
    tr("Cada persona usa su propia clave gratuita. Se guarda solo en el llavero de este iPhone.\n\nSi aún no la tienes, se abrirá Garmin Connect: entra, crea la clave, CÓPIALA (solo se muestra una vez) y cierra la página para volver aquí.",
       "Everyone uses their own free key. It is stored only in the Keychain of this iPhone.\n\nIf you do not have one yet, Garmin Connect will open: sign in, create the key, COPY it (it is shown only once) and close the page to come back here."),
    [{ label: tr("Crear mi clave", "Create my key"), open: true }, { label: tr("Ya tengo la clave", "I already have a key") }], tr("Más tarde", "Later"));
  if (!step) return false;
  if (step.open) await Safari.openInApp(KEY_PAGE, true);
  for (;;) {
    const a = new Alert();
    a.title = tr("Pega tu clave", "Paste your key");
    a.message = tr("No la compartas con nadie.", "Never share it with anyone.");
    a.addSecureTextField(tr("clave", "key"));
    a.addAction(tr("Guardar", "Save"));
    a.addCancelAction(tr("Cancelar", "Cancel"));
    if ((await a.presentAlert()) < 0) return false;
    const key = a.textFieldValue(0).replace(/\s+/g, "");
    if (!key) continue;
    const result = await checkKey(key);
    if (result === "rejected") {
      if (await confirm(tr("Garmin no acepta la clave", "Garmin rejected the key"), tr("Puede estar incompleta o caducada.", "It may be incomplete or expired."), tr("Pegar otra vez", "Paste again"))) continue;
      return false;
    }
    Keychain.set(KEY_NAME, key);
    if (result === "ok") await say(tr("Clave correcta", "The key works"), tr("Guardada en el llavero del iPhone.", "Stored in the iPhone Keychain."));
    else {
      forget(TOKEN_CACHE); // a token of an older key must not be mixed with the new key
      await say(tr("Clave guardada sin comprobar", "Key saved but not checked"), result);
    }
    return true;
  }
}
async function keyMenu() {
  if (!Keychain.contains(KEY_NAME)) return setupKey();
  const c = await choose(tr("Clave de Garmin", "Garmin key"), tr("Hay una clave guardada en este iPhone.", "There is a key stored on this iPhone."), [
    { label: tr("Probar la clave", "Test the key"), run: async () => {
      const r = await checkKey(Keychain.get(KEY_NAME));
      if (r === "ok") await say(tr("Clave correcta", "The key works"), tr("Garmin ha respondido bien.", "Garmin answered correctly."));
      else if (r === "rejected") await say(tr("Garmin no acepta la clave", "Garmin rejected the key"), tr("Seguramente ha caducado. Crea una nueva y cámbiala aquí.", "It has probably expired. Create a new one and change it here."));
      else await say(tr("No se pudo comprobar", "Could not check it"), r);
    } },
    { label: tr("Cambiar la clave", "Change the key"), run: setupKey },
    { label: tr("Borrar la clave de este iPhone", "Delete the key from this iPhone"), destructive: true, run: async () => {
      if (!(await confirm(tr("¿Borrar la clave?", "Delete the key?"), tr("Los widgets dejarán de actualizarse. Para anularla del todo, bórrala también en Garmin Connect.", "The widgets will stop updating. To revoke it completely, delete it in Garmin Connect too."), tr("Borrar", "Delete"), true))) return;
      forget(KEY_NAME);
      forget(TOKEN_CACHE);
    } }
  ]);
  if (c) await c.run();
}

// ---------- widget Parameter and previews ----------
async function pickWidget(title, withPages) { // pages (hall of fame) are opened, not placed on the home screen
  const list = installed().widgets.filter(w => withPages || !w.page);
  if (!list.length) { await say(title, tr("Primero instala los widgets.", "Install the widgets first.")); return null; }
  const c = await choose(title, null, list.map(w => ({ label: w.title[LANG], widget: w })));
  return c && c.widget;
}
function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !isNaN(d) && d.toISOString().slice(0, 10) === s && d.getTime() <= Date.now();
}
async function askDate(title) {
  for (let message = tr("Formato AAAA-MM-DD, por ejemplo 2026-01-01", "Format YYYY-MM-DD, for example 2026-01-01"); ; message = tr("Fecha no válida. Usa AAAA-MM-DD y un día que ya haya pasado.", "Invalid date. Use YYYY-MM-DD and a day in the past.")) {
    const a = new Alert();
    a.title = title;
    a.message = message;
    a.addTextField("2026-01-01");
    a.addAction("OK");
    a.addCancelAction(tr("Cancelar", "Cancel"));
    if ((await a.presentAlert()) < 0) return null;
    const v = a.textFieldValue(0).trim();
    if (validDate(v)) return v;
  }
}
async function customize() {
  const w = await pickWidget(tr("Personalizar un widget", "Customize a widget"));
  if (!w) return;
  const values = [];
  for (const p of w.parameters) {
    const c = await choose(p.title[LANG], null, p.options.map(o => ({ label: o.label[LANG], option: o })));
    if (!c) return;
    const v = c.option.input === "date" ? await askDate(p.title[LANG]) : c.option.value;
    if (v === null) return;
    values.push(v);
  }
  const parameter = values.join(",").replace(/,+$/, "");
  Pasteboard.copy(parameter);
  await say(tr("Copiado: ", "Copied: ") + parameter, tr("En la pantalla de inicio, mantén pulsado el widget > Editar widget:\n\nScript: ", "On the home screen, long press the widget > Edit Widget:\n\nScript: ") + w.scriptName + "\nParameter: " + tr("pega el texto copiado", "paste the copied text"));
}
async function openScript() { // returns true when it leaves this script
  const w = await pickWidget(tr("Abrir", "Open"), true);
  if (!w) return false;
  Safari.open("scriptable:///run/" + encodeURIComponent(w.scriptName));
  return true;
}
async function howToAdd() {
  const names = installed().widgets.filter(w => !w.page).map(w => "- " + w.scriptName).join("\n");
  const c = await choose(tr("Poner el widget", "Add the widget"),
    tr("1. Mantén pulsada la pantalla de inicio\n2. Editar > Añadir widget > Scriptable\n3. Elige el tamaño y añádelo\n4. Mantén pulsado el widget > Editar widget\n5. En Script elige:\n", "1. Long press the home screen\n2. Edit > Add Widget > Scriptable\n3. Choose the size and add it\n4. Long press the widget > Edit Widget\n5. In Script choose:\n") + names,
    [{ label: tr("Abrir la guía con imágenes", "Open the guide with pictures") }], "OK");
  if (c) await Safari.openInApp(GUIDE, true);
}

// ---------- run ----------
async function main() {
  if (!installed().widgets.length) { // first time: everything in order
    if (await installOrUpdate()) {
      if (Keychain.contains(KEY_NAME) || (await setupKey())) await howToAdd();
    }
  }
  for (;;) {
    const v = installed().version;
    const c = await choose("SportWidgets", v ? tr("Versión ", "Version ") + v : tr("Sin instalar", "Not installed"), [
      { label: tr("Instalar o actualizar", "Install or update"), run: installOrUpdate },
      { label: tr("Clave de Garmin", "Garmin key"), run: keyMenu },
      { label: tr("Personalizar un widget", "Customize a widget"), run: customize },
      { label: tr("Abrir un widget o el salón de la fama", "Open a widget or the hall of fame"), run: openScript, leaves: true },
      { label: tr("Ayuda", "Help"), run: howToAdd }
    ], tr("Salir", "Exit"));
    if (!c) return;
    const result = await c.run();
    if (c.leaves && result) return;
  }
}
if (config.runsInWidget) {
  const w = new ListWidget();
  const t = w.addText(tr("Este es el instalador. Edita el widget y en Script elige RunPet o Weekly Km.", "This is the installer. Edit the widget and choose RunPet or Weekly Km as the Script."));
  t.font = Font.systemFont(12);
  Script.setWidget(w);
} else {
  await main();
}
Script.complete();
