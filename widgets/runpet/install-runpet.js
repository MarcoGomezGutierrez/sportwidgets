// RunPet installer for Scriptable (iPhone). Paste this small script into Scriptable and run it once.
// It downloads the widget file `runpet2.js` and the hall of fame viewer `runpet2-hall.js` from this repository and saves them in
// Scriptable as the scripts "RunPet" and "RunPet Hall of Fame".
// It only SAVES the file (nothing downloaded is run by this script) and it never touches your Garmin key or your pet.
// Run it again any time to update the widget: your key (Keychain) and your pet (checkpoint file) are kept.
const BASE = "https://raw.githubusercontent.com/MarcoGomezGutierrez/sportwidgets/main/widgets/runpet/";
// min = the real files are about 120 KB and 40 KB; a much smaller answer is an error page, not our script
const FILES = [
  { name: "RunPet", url: BASE + "runpet2.js", min: 50000 },
  { name: "RunPet Hall of Fame", url: BASE + "runpet2-hall.js", min: 20000 }
];
const SCRIPT_NAME = FILES[0].name; // the one that is opened after installing

const ES = String(Device.language()).toLowerCase().startsWith("es");
const T = ES
  ? { installed: "Instalado", updated: "Actualizado", ok: "Listo", body: s => "RunPet y RunPet Hall of Fame (" + s + " KB) estan guardados en Scriptable.\n\nSiguiente paso: abrir RunPet una vez para pegar tu clave de Garmin.", open: "Abrir RunPet ahora", later: "Mas tarde",
      failTitle: "No se pudo instalar", http: c => "El servidor respondio " + c + ".", bad: "El fichero descargado no parece el widget de RunPet. No se ha guardado nada.", net: "Sin conexion o el repositorio no esta disponible." }
  : { installed: "Installed", updated: "Updated", ok: "Done", body: s => "RunPet and RunPet Hall of Fame (" + s + " KB) are saved in Scriptable.\n\nNext step: open RunPet once to paste your Garmin key.", open: "Open RunPet now", later: "Later",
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
  const codes = [];
  for (const f of FILES) { // download and check everything first: nothing is saved unless all files are good
    let code, status;
    try {
      const req = new Request(f.url);
      req.timeoutInterval = 30;
      code = await req.loadString();
      status = req.response && req.response.statusCode;
    } catch (e) { return fail(T.net); }
    if (status !== 200) return fail(T.http(status));
    if (typeof code !== "string" || code.length < f.min || !code.includes("Runpet v2")) return fail(T.bad);
    codes.push(code);
  }
  const fm = scriptsFolder();
  let existed = false, size = 0;
  FILES.forEach((f, i) => {
    const path = fm.joinPath(fm.documentsDirectory(), f.name + ".js");
    if (fm.fileExists(path)) existed = true;
    fm.writeString(path, codes[i]);
    size += codes[i].length;
  });

  const a = new Alert();
  a.title = existed ? T.updated : T.installed;
  a.message = T.body(Math.round(size / 1024));
  a.addAction(T.open);
  a.addCancelAction(T.later);
  if (await a.presentAlert() === 0) Safari.open("scriptable:///run/" + encodeURIComponent(SCRIPT_NAME));
  Script.complete();
}
await main();
