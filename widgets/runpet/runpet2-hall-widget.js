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
