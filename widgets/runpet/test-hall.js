// Checks the hall of fame script for Scriptable (generated runpet2-hall.js) against a fake Scriptable: with a saved pet it opens the
// page full screen with one card per creature, without a saved pet it shows a notice.
const fs = require('fs');
const path = require('path');
const { addDays } = require('./runpet-engine.js');
const E2 = require('./runpet-engine2.js');
const hallLib = require('./runpet-hall.js');
const bundle = fs.readFileSync(path.join(__dirname, 'runpet2-hall.js'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };

// a life with a long break so the first creature dies and an heir is born
const START = '2025-01-06', acts = [];
for (let i = 0; i < 120; i++) acts.push({ date: addDays(START, i), typeKey: 'running', minutes: 50, km: 9, load: 105, avgHR: 146, maxHR: 170 });
for (let i = 200; i < 260; i++) acts.push({ date: addDays(START, i), typeKey: 'running', minutes: 50, km: 9, load: 105, avgHR: 146, maxHR: 170 });
const pet = E2.simulate(acts, { birth: START, today: addDays(START, 259), profile: { restHr: 50, maxHr: 204 } });
const cp = { last: { res: { pet, userKey: '424242', birth: START, week: [], weekTotal: 0 } }, state: { graveyard: pet.graveyard } };

async function run(files, lang) {
  const log = { html: null, notice: null };
  class Alert { addCancelAction() {} async present() { log.notice = this.message } }
  const fm = { documentsDirectory: () => '/docs', joinPath: (a, b) => a + '/' + b, fileExists: p => p in files, readString: p => files[p] };
  const WebView = { loadHTML: async (html, base, size, full) => { log.html = html; log.full = full } };
  await new AsyncFunction('Alert', 'FileManager', 'WebView', 'Script', 'Device', bundle)(Alert, { local: () => fm }, WebView, { complete() {} }, { language: () => lang });
  return log;
}
(async () => {
  ok('the test life has a hall of fame', pet.graveyard.length >= 1, pet.graveyard.length + ' entries');
  let r = await run({ '/docs/runpet2-checkpoint.json': JSON.stringify(cp) }, 'es_ES');
  const cards = r.html ? (r.html.match(/class="card /g) || []).length : 0;
  ok('opens the page full screen', !!r.html && r.full === true && !r.notice);
  ok('one card per past creature plus the living one', cards === pet.graveyard.length + 1, cards + ' cards');
  ok('uses the language of the phone', r.html.includes('Salón de la fama'));
  r = await run({ '/docs/runpet2-checkpoint.json': JSON.stringify(cp) }, 'en');
  ok('English page', r.html.includes('Hall of fame'));
  r = await run({}, 'en');
  ok('no saved pet: a notice, no page', !r.html && /RunPet script/.test(r.notice));
  const extra = JSON.parse(JSON.stringify(cp)); extra.state.graveyard = []; extra.last.res.pet.graveyardExtra = pet.graveyard;
  ok('hall of fame entries kept in graveyardExtra are not lost', hallLib.fromCheckpoint(extra).pet.graveyard.length === pet.graveyard.length);
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
})();
