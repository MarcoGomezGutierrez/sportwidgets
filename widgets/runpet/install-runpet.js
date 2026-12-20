// RunPet installer for Scriptable (iPhone). Paste this small script into Scriptable and run it once.
// It downloads the widget file `runpet2.js` from this repository and saves it in Scriptable as the script "RunPet".
// It only SAVES the file (nothing downloaded is run by this script) and it never touches your Garmin key or your pet.
// Run it again any time to update the widget: your key (Keychain) and your pet (checkpoint file) are kept.
const SOURCE = "https://raw.githubusercontent.com/MarcoGomezGutierrez/sportwidgets/main/widgets/runpet/runpet2.js";
const SCRIPT_NAME = "RunPet";
const MIN_SIZE = 50000; // the real file is about 117 KB; a smaller answer is an error page, not the widget

const ES = String(Device.language()).toLowerCase().startsWith("es");
const T = ES
  ? { installed: "Instalado", updated: "Actualizado", ok: "Listo", body: s => "RunPet (" + s + " KB) esta guardado en Scriptable.\n\nSiguiente paso: abrirlo una vez para pegar tu clave de Garmin.", open: "Abrir RunPet ahora", later: "Mas tarde",
      failTitle: "No se pudo instalar", http: c => "El servidor respondio " + c + ".", bad: "El fichero descargado no parece el widget de RunPet. No se ha guardado nada.", net: "Sin conexion o el repositorio no esta disponible." }
  : { installed: "Installed", updated: "Updated", ok: "Done", body: s => "RunPet (" + s + " KB) is saved in Scriptable.\n\nNext step: open it once to paste your Garmin key.", open: "Open RunPet now", later: "Later",
      failTitle: "Could not install", http: c => "The server answered " + c + ".", bad: "The downloaded file does not look like the RunPet widget. Nothing was saved.", net: "No connection, or the repository is not available." };

async function fail(message) {
  const a = new Alert();
  a.title = T.failTitle;
  a.message = message;
  a.addCancelAction("OK");
  await a.present();
  Script.complete();
}

// Scriptable keeps its scripts in iCloud Drive when iCloud is enabled for the app, and locally otherwise.
function scriptsFolder() {
  try { const f = FileManager.iCloud(); f.documentsDirectory(); return f; } catch (e) { return FileManager.local(); }
}

async function main() {
  let code, status;
  try {
    const req = new Request(SOURCE);
    req.timeoutInterval = 30;
    code = await req.loadString();
    status = req.response && req.response.statusCode;
  } catch (e) { return fail(T.net); }
  if (status !== 200) return fail(T.http(status));
  if (typeof code !== "string" || code.length < MIN_SIZE || !code.includes("Runpet v2")) return fail(T.bad);

  const fm = scriptsFolder();
  const path = fm.joinPath(fm.documentsDirectory(), SCRIPT_NAME + ".js");
  const existed = fm.fileExists(path);
  fm.writeString(path, code);

  const a = new Alert();
  a.title = existed ? T.updated : T.installed;
  a.message = T.body(Math.round(code.length / 1024));
  a.addAction(T.open);
  a.addCancelAction(T.later);
  if (await a.presentAlert() === 0) Safari.open("scriptable:///run/" + encodeURIComponent(SCRIPT_NAME));
  Script.complete();
}
await main();
