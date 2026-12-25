// Draws the pictures of the install guide: widget examples (made-up data) and a placeholder for every missing screenshot.
// Real screenshots are never overwritten. Usage: node tools/build-guide-images.js
const fs = require('fs');
const path = require('path');
const { rectsToPng, isPlaceholder } = require('./png.js');
const { createApp } = require('./scriptable-mock.js');
const root = path.join(__dirname, '..'), out = path.join(root, 'docs', 'install', 'img');
const runpetDir = path.join(root, 'widgets', 'runpet');
fs.mkdirSync(out, { recursive: true });
const save = (name, png) => { fs.writeFileSync(path.join(out, name), png); console.log('docs/install/img/' + name + '  ' + Math.ceil(png.length / 1024) + ' KB') };

(async () => {
  // ---- weekly km, on a fixed Friday ----
  const FRIDAY = Date.UTC(2026, 8, 18, 12);
  class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(FRIDAY) } static now() { return FRIDAY } }
  const weekly = fs.readFileSync(path.join(root, 'widgets', 'weekly-km', 'weekly-km.js'), 'utf8').replace('const USE_DEMO = false', 'const USE_DEMO = true');
  for (const [language, suffix] of [['es', ''], ['en', '-en']]) {
    const app = createApp({ Date: FixedDate, language });
    await app.run(weekly);
    ['small', 'medium', 'large'].forEach((kind, i) => { const m = app.images[i]; save('widget-weekly-km-' + kind + suffix + '.png', rectsToPng(m.width, m.height, m.rects, { scale: 2, radius: 22 })) });
    // one picture per Parameter value, for docs/widgets
    for (const [name, parameter] of [['gameboy', 'gameboy'], ['paper', 'paper'], ['neon', 'neon'], ['athlete-f', 'arcade,f'], ['pose-2', 'arcade,m,2'], ['pose-3', 'arcade,m,3'], ['pose-4', 'arcade,m,4']]) {
      const variant = createApp({ Date: FixedDate, language, parameter });
      await variant.run(weekly);
      const m = variant.images[1];
      save('widget-weekly-km-' + name + suffix + '.png', rectsToPng(m.width, m.height, m.rects, { scale: 2, radius: 22 }));
    }
  }

  // ---- runpet, after 400 days of made-up training ----
  require(path.join(runpetDir, 'svg-context.js')).install();
  const ui = require(path.join(runpetDir, 'runpet-ui.js')), engine = require(path.join(runpetDir, 'runpet-engine2.js'));
  const { addDays } = require(path.join(runpetDir, 'runpet-engine.js'));
  const birth = '2025-01-06', acts = [];
  for (let i = 0; i < 400; i++) if (i % 7 !== 6) acts.push({ date: addDays(birth, i), typeKey: 'running', minutes: 50, km: 9, load: 105, avgHR: 146, maxHR: 170 });
  const pet = engine.simulate(acts, { birth, today: addDays(birth, 399), profile: { restHr: 50, maxHr: 204 } });
  const sports = [['run'], ['run', 'strength'], ['swim'], ['trail'], ['bike'], [], []];
  const week = [0, 1, 2, 3, 4, 5, 6].map(i => ({ date: 'd' + i, km: [8, 10, 2, 13, 12, 0, 0][i], effort: [90, 120, 60, 150, 80, 0, 0][i], active: i < 5, gym: i === 1, sports: sports[i], future: i > 4 }));
  const data = { pet, week, weekTotal: 45, birth, userKey: '424242', pending: false, offline: false };
  const pictures = [['small', 'small', 'a'], ['small-b', 'small', 'b'], ['small-c', 'small', 'c'], ['medium-a', 'medium', 'a'], ['medium-b', 'medium', 'b'], ['medium-c', 'medium', 'c'],
    ['large', 'large', 'a'], ['large-b', 'large', 'b'], ['large-c', 'large', 'c'], ['paper', 'medium', 'b', 'paper'], ['retro', 'medium', 'b', 'retro'], ['neon', 'medium', 'b', 'neon']];
  for (const [name, kind, layout, palette = 'arcade'] of pictures) {
    for (const [language, suffix] of [['es', ''], ['en', '-en']]) {
      const m = ui.render(kind, { layout, palette }, data, language);
      save('widget-runpet-' + name + suffix + '.png', rectsToPng(m.width, m.height, m.rects, { scale: 2, radius: 22 }));
    }
  }

  // ---- placeholders ----
  const W = 260, H = 563;
  for (const shot of JSON.parse(fs.readFileSync(path.join(root, 'docs', 'install', 'shots.json'), 'utf8'))) {
    const file = path.join(out, shot.file);
    if (fs.existsSync(file) && !isPlaceholder(fs.readFileSync(file))) { console.log('kept real screenshot ' + shot.file); continue }
    const rects = [{ x: 0, y: 0, w: W, h: H, c: '#d9dce6' }, { x: 3, y: 3, w: W - 6, h: H - 6, c: '#f4f5f9' }];
    const text = (t, y, s, c) => { let x = Math.round((W - ui.textWidth(t, s)) / 2); for (const ch of t) { ui.GL[ch].forEach((row, r) => [...row].forEach((on, q) => { if (on === '#') rects.push({ x: x + q * s, y: y + r * s, w: s, h: s, c }) })); x += (ui.GL[ch][0].length + 1) * s } };
    text(shot.file.slice(0, 2), 150, 10, '#3b5dc9');
    shot.lines.forEach((t, i) => text(t, 260 + i * 26, 3, '#1a1c2c'));
    text('CAPTURA PENDIENTE', 400, 2, '#b13e53');
    save(shot.file, rectsToPng(W, H, rects, { placeholder: true, radius: 24 }));
  }
})().catch(e => { console.error(e); process.exit(1) });
