// Tests the built release (dist format) inside the Scriptable stand-in: first installation, key, updates, bad downloads, Parameter,
// previews, and that every published script runs. No network. Run: node tools/test-installer.js
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { createApp } = require('./scriptable-mock.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (!cond && extra !== undefined ? '  ' + JSON.stringify(extra) : '')) };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sportwidgets-'));
const build = tag => { // like `git tag`, but without needing the tag to exist
  const out = path.join(tmp, tag);
  execFileSync(process.execPath, [path.join(__dirname, 'build-release.js'), '--tag=' + tag, '--out=' + out], { stdio: 'pipe', env: Object.assign({}, process.env, { GITHUB_REPOSITORY: 'someone/sportwidgets' }) });
  return out;
};
const V1 = build('v0.1.0-beta.1'), V2 = build('v0.1.0-beta.2');
const text = (dir, f) => fs.readFileSync(path.join(dir, f), 'utf8');
const CLOUD = '/icloud/Documents/', STATE = '/local/Documents/sportwidgets-state.json', KEY = 'garmin_personal_api_key', TOKEN = 'garmin_token_cache';
const jwt = 'h.' + Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 86400 })).toString('base64url') + '.s';

// GitHub and Garmin stand-in. latest = folder served as the latest release.
function http(latest, { goodKey = 'GOODKEY', garmin, broken } = {}) {
  return req => {
    let m;
    if ((m = req.url.match(/^https:\/\/github\.com\/someone\/sportwidgets\/releases\/latest\/download\/([\w.-]+)$/))) return { status: 200, body: fs.readFileSync(path.join(latest, m[1])) };
    if ((m = req.url.match(/^https:\/\/github\.com\/someone\/sportwidgets\/releases\/download\/([\w.-]+)\/([\w.-]+)$/))) {
      const body = fs.readFileSync(path.join(tmp, m[1], m[2]));
      return { status: 200, body: broken === m[2] ? body.subarray(0, 500) : body };
    }
    if (req.url.endsWith('/personal-api-key/token')) return garmin || (req.headers.Authorization === 'ApiKey ' + goodKey ? { status: 200, body: jwt } : { status: 401, body: '' });
    return { status: 404, body: '' };
  };
}
// Answers dialogs in order: 'label' taps the action containing it, null cancels, { type, tap } fills the field first.
// When the script is over it cancels everything, and unused or impossible answers are reported.
function player(steps) {
  const left = steps.slice(), problems = [];
  const answer = a => {
    if (!left.length) { if (a.cancel === undefined) return 0; return -1 }
    let s = left.shift();
    if (s === null) return -1;
    if (typeof s === 'object') { a.values[0] = s.type; s = s.tap }
    const i = a.actions.findIndex(t => t.includes(s));
    if (i < 0) { problems.push('"' + s + '" not in "' + a.title + '" ' + JSON.stringify(a.actions)); return -1 }
    return i;
  };
  return { answer, done: () => problems.concat(left.map(s => 'unused ' + JSON.stringify(s))) };
}
async function play(source, steps, o) {
  const p = player(steps), app = createApp(Object.assign({ answer: p.answer }, o));
  await app.run(source);
  app.problems = p.done();
  return app;
}
const carry = app => ({ files: app.files, keychain: app.keychain });

(async () => {
  // ---- sha256 against Node ----
  const { sha256 } = require('../installer/sha256.js');
  const sizes = [0, 1, 3, 55, 56, 63, 64, 65, 119, 120, 1000, 100003];
  ok('sha256 equals Node for ' + sizes.length + ' sizes', sizes.every(n => { const b = crypto.randomBytes(n); return sha256(Array.from(b)) === crypto.createHash('sha256').update(b).digest('hex') }));
  ok('sha256 also accepts signed bytes', sha256([-1, -128, 5]) === sha256([255, 128, 5]));

  // ---- built files ----
  const imported = JSON.parse(text(V1, 'SportWidgets.scriptable'));
  ok('the .scriptable file has the expected fields', imported.name === 'SportWidgets' && imported.icon.glyph && Array.isArray(imported.share_sheet_inputs) && imported.script.includes('v0.1.0-beta.1'));
  ok('no build marks are left', !/__(VERSION|REPO|GUIDE_REF)__/.test(imported.script));
  ok('release notes are complete', !/\{\{|\}\}/.test(text(V1, 'RELEASE_NOTES.md')));

  // ---- first installation, in Spanish, from the imported file ----
  let app = await play(imported.script, ['Instalar', 'OK', 'Crear mi clave', { type: ' GOOD KEY\n', tap: 'Guardar' }, 'OK', null, null], { http: http(V1) });
  ok('first run follows the guided steps', app.problems.length === 0, app.problems);
  ok('every script is written next to the installer', app.files.has(CLOUD + 'Weekly Km.js') && app.files.has(CLOUD + 'RunPet Hall of Fame.js') && app.files.has(CLOUD + 'RunPet.js'), [...app.files.keys()]);
  ok('the written widget is the published file', app.files.get(CLOUD + 'RunPet.js').equals(fs.readFileSync(path.join(V1, 'runpet2.js'))));
  ok('Garmin Connect is opened to create the key', app.opened[0] === 'https://connect.garmin.com/app/settings/personalApiToken');
  ok('the key is cleaned and stored, and the token cached', app.keychain.get(KEY) === 'GOODKEY' && JSON.parse(app.keychain.get(TOKEN)).token === jwt);
  ok('the key is never written to files or logs', ![...app.files.values()].some(b => b.includes('GOODKEY')) && !app.log.join().includes('GOODKEY'));
  ok('the script finishes', app.completed === true);
  const base = carry(app);

  // ---- update ----
  app = await play(text(V1, 'SportWidgets.js'), ['Instalar o actualizar', 'Actualizar', 'OK', null], Object.assign({ http: http(V2) }, { files: new Map(base.files), keychain: new Map(base.keychain) }));
  ok('update replaces the widgets', app.problems.length === 0 && app.files.get(CLOUD + 'Weekly Km.js').equals(fs.readFileSync(path.join(V2, 'weekly-km.js'))), app.problems);
  ok('update replaces the installer itself', app.files.get(app.self).equals(fs.readFileSync(path.join(V2, 'SportWidgets.js'))));
  ok('update keeps the key', app.keychain.get(KEY) === 'GOODKEY');
  ok('update offers the new version', app.alerts.some(a => a.title.includes('0.1.0-beta.2')));

  // ---- a broken download changes nothing ----
  app = await play(text(V1, 'SportWidgets.js'), ['Instalar o actualizar', 'Actualizar', 'OK', null], { http: http(V2, { broken: 'runpet2.js' }), files: new Map(base.files), keychain: new Map(base.keychain) });
  ok('a broken download leaves the old installation', app.problems.length === 0 && app.files.get(CLOUD + 'Weekly Km.js').equals(fs.readFileSync(path.join(V1, 'weekly-km.js'))) && JSON.parse(app.files.get(STATE)).manifest.version === '0.1.0-beta.1', app.problems);
  app = await play(imported.script, ['OK', null], {});
  ok('without a release it explains the problem', app.alerts.some(a => /HTTP 404/.test(a.message || '')), app.problems);

  // ---- key: wrong, blocked, delete ----
  const withFiles = () => ({ files: new Map(base.files) });
  app = await play(imported.script, ['Clave de Garmin', 'Ya tengo', { type: 'BAD', tap: 'Guardar' }, null, null], Object.assign({ http: http(V1) }, withFiles()));
  ok('a rejected key is not stored', !app.keychain.has(KEY) && app.problems.length === 0, app.problems);
  app = await play(imported.script, ['Clave de Garmin', 'Ya tengo', { type: 'GOODKEY', tap: 'Guardar' }, 'OK', 'Clave de Garmin', 'Probar', 'OK', null], Object.assign({ http: http(V1, { garmin: { status: 429, body: '', headers: {} } }) }, withFiles()));
  ok('after an HTTP 429 the key is kept and Garmin is not asked again', app.keychain.has(KEY) && app.requests.filter(u => u.includes('garmin')).length === 1 && app.problems.length === 0, app.problems);
  app = await play(imported.script, ['Clave de Garmin', 'Borrar', 'Borrar', null], { http: http(V1), files: new Map(base.files), keychain: new Map(base.keychain) });
  ok('deleting removes the key and the token', !app.keychain.has(KEY) && !app.keychain.has(TOKEN), app.problems);

  // ---- Parameter and preview ----
  app = await play(imported.script, ['Personalizar', 'Km', 'verde', 'Mujer', 'Pose 3', 'OK', null], withFiles());
  ok('weekly km Parameter', app.pasteboard === 'gameboy,f,3', [app.pasteboard, app.problems]);
  app = await play(imported.script, ['Personalizar', 'mascota', 'protagonista', 'Arcade', 'Hoy', 'OK', null], withFiles());
  ok('runpet Parameter without a date', app.pasteboard === 'a,arcade', [app.pasteboard, app.problems]);
  app = await play(imported.script, ['Personalizar', 'mascota', 'esfuerzo', 'Papel', 'otra fecha', { type: '2026-02-31', tap: 'OK' }, { type: '2999-01-01', tap: 'OK' }, { type: '2026-01-01', tap: 'OK' }, 'OK', null], withFiles());
  ok('runpet Parameter asks again for bad dates', app.pasteboard === 'b,paper,2026-01-01' && app.problems.length === 0, [app.pasteboard, app.problems]);
  app = await play(imported.script, ['Abrir', 'mascota'], withFiles());
  ok('preview runs the widget script', app.opened[0] === 'scriptable:///run/RunPet' && app.completed, app.opened);

  app = await play(imported.script, ['Personalizar', null, 'Abrir', 'Salón'], withFiles());
  ok('the hall of fame can be opened but not customized', app.opened[0] === 'scriptable:///run/RunPet%20Hall%20of%20Fame' && !app.alerts[1].actions.some(t => /Salón/.test(t)), app.problems);
  // someone who used the older installer (scripts RunPet and RunPet Hall of Fame, key already stored)
  app = await play(imported.script, ['Instalar', 'OK', null, null], { http: http(V1), keychain: new Map([[KEY, 'GOODKEY']]), files: new Map([[CLOUD + 'RunPet.js', Buffer.from('old')], ['/local/Documents/runpet2-checkpoint.json', Buffer.from('{"pet":1}')]]) });
  ok('replaces the scripts of the older installer and keeps the pet and the key', app.files.get(CLOUD + 'RunPet.js').equals(fs.readFileSync(path.join(V1, 'runpet2.js'))) && app.files.get('/local/Documents/runpet2-checkpoint.json').toString() === '{"pet":1}' && app.keychain.get(KEY) === 'GOODKEY' && app.problems.length === 0, app.problems);

  // ---- English, no iCloud, and used as a widget by mistake ----
  app = await play(imported.script, ['Install', 'OK', null, null], { http: http(V1), language: 'en', noCloud: true, filename: '/local/Documents/SportWidgets.js' });
  ok('works in English without iCloud', app.files.has('/local/Documents/RunPet.js') && app.problems.length === 0, app.problems);
  app = await play(imported.script, [], { inWidget: true });
  ok('used as a widget it explains what to do', app.widget && /instalador/.test(app.widget.texts[0]) && app.alerts.length === 0);

  // ---- the paste-in bootstrap of both guides ----
  for (const lang of ['es', 'en']) {
    const code = text(path.join(__dirname, '..', 'docs', 'install'), lang + '.md').match(/```js\r?\n([\s\S]*?)```/)[1];
    app = await play(code, ['OK'], { filename: CLOUD + 'Untitled.js', http: r => http(V1)({ url: r.url.replace(/github\.com\/[\w-]+\//, 'github.com/someone/'), headers: {} }) });
    ok('alternative method of ' + lang + '.md installs the installer', app.files.get(CLOUD + 'SportWidgets.js').equals(fs.readFileSync(path.join(V1, 'SportWidgets.js'))));
  }

  // ---- the parameter pages (docs/widgets) list every value of the catalog, and no link or picture of the docs is broken ----
  const docs = path.join(__dirname, '..', 'docs');
  for (const lang of ['es', 'en']) {
    const guide = text(path.join(docs, 'install'), lang + '.md'), pages = [[path.join(docs, 'install'), guide]], missing = [];
    for (const w of JSON.parse(text(V1, 'manifest.json')).widgets.filter(x => x.parameters.length)) {
      const page = path.join(docs, 'widgets', lang, w.id + '.md'), body = fs.existsSync(page) ? fs.readFileSync(page, 'utf8') : '';
      pages.push([path.dirname(page), body]);
      if (!guide.includes('../widgets/' + lang + '/' + w.id + '.md')) missing.push(w.id + ' in the guide table');
      for (const o of w.parameters.flatMap(p => p.options)) if (o.value && !body.includes('`' + o.value + '`')) missing.push(w.id + ': ' + o.value);
    }
    for (const [dir, body] of pages) for (const m of body.matchAll(/(?:src="|\]\()([^")#]+)/g)) if (!/^https?:/.test(m[1]) && !fs.existsSync(path.join(dir, m[1]))) missing.push(m[1]);
    ok('parameter pages in ' + lang + ' are complete', missing.length === 0, missing);
  }

  // ---- weekly km in both languages, and the old style name ----
  const weekly = text(V1, 'weekly-km.js'), draw = async (language, parameter, body) => {
    const a = createApp({ language, parameter, keychain: new Map([[KEY, 'GOODKEY']]), http: r => r.url.endsWith('/token') ? { status: 200, body: jwt } : body });
    await a.run(weekly);
    return a.images.map(m => JSON.stringify(m.rects));
  };
  const good = { status: 200, body: '[]' }, bad = { status: 500, body: '' };
  const [es, en, esBad, enBad] = await Promise.all([draw('es', null, good), draw('en-US', null, good), draw('es', null, bad), draw('en', null, bad)]);
  ok('weekly km draws different texts in es and en, with and without data', [0, 1, 2].every(k => new Set([es[k], en[k], esBad[k], enBad[k]]).size === 4));
  ok('weekly km still accepts the old style name papel', (await draw('es', 'papel,f,2', good))[1] === (await draw('es', 'paper,f,2', good))[1] && (await draw('es', 'paper,f,2', good))[1] !== es[1]);

  // ---- every published widget runs, in the app and as a widget, and understands every Parameter the installer offers ----
  const garminData = req => req.url.endsWith('/token') ? { status: 200, body: jwt } : { status: 200, body: '[]' };
  for (const w of JSON.parse(text(V1, 'manifest.json')).widgets.filter(x => !x.page)) {
    const source = text(V1, w.file), last = w.parameters.map(p => p.options.filter(o => !o.input).pop().value).join(',');
    app = createApp({ http: garminData, answer: () => 0, keychain: new Map([[KEY, 'GOODKEY']]) });
    await app.run(source);
    ok(w.file + ' draws its 3 sizes inside the app', app.images.length === 3 && app.images.every(i => i && i.rects.length > 100), app.log);
    for (const family of ['small', 'medium', 'large']) {
      app = createApp({ http: garminData, inWidget: true, family, parameter: last, keychain: new Map([[KEY, 'GOODKEY']]) });
      await app.run(source);
      ok(w.file + ' works as a ' + family + ' widget (' + last + ')', !!(app.widget && app.widget.backgroundImage), app.log);
    }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
