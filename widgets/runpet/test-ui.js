// Draws every widget size, layout, palette and mood with the Node stand-in for DrawContext. Run: node test-ui.js
require('./svg-context.js').install();
const UI = require('./runpet-ui.js');
const E2 = require('./runpet-engine2.js');
const { addDays } = require('./runpet-engine.js');
let fails = 0;
const ok = (name, cond, extra) => { if (!cond) fails++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')) };

const prof = { restHr: 50, maxHr: 204 };
const START = '2025-01-06', acts = [];
for (let i = 0; i < 400; i++) if (i % 7 !== 6) acts.push({ date: addDays(START, i), typeKey: 'running', minutes: 50, km: 9, load: 105, avgHR: 146, maxHR: 170 });
const base = E2.simulate(acts, { birth: START, today: addDays(START, 399), profile: prof });
const SPORTS = [['run', 'strength', 'mind'], ['bike'], ['strength'], ['swim', 'trail', 'walk'], ['run', 'run2'], [], []];
const week = [0, 1, 2, 3, 4, 5, 6].map(i => ({ date: 'd' + i, km: i < 5 ? 99.5 + i : 0, effort: i < 5 ? 105 : 0, active: i < 5, gym: i === 2, future: i > 4, sports: SPORTS[i].filter(n => n !== 'run2') }));
const mk = over => ({ pet: Object.assign({}, base, over), week, weekTotal: 45, birth: START, userKey: '424242', pending: false, offline: false });
const SIZES = { small: [158, 158], medium: [338, 158], large: [338, 354] };
const MOODS = ['happy', 'worried', 'sick', 'critical', 'recovering', 'dead', 'sleepy', 'glory'];
let drawn = 0, bad = 0;
for (const kind of Object.keys(SIZES)) for (const layout of ['a', 'b', 'c']) for (const palette of ['arcade', 'paper', 'retro', 'neon']) for (const lang of ['en', 'es']) for (const mood of MOODS) {
  const img = UI.render(kind, { layout, palette }, mk({ mood, health: mood === 'critical' ? 20 : mood === 'sick' ? 50 : 100, glory: mood === 'glory' }), lang);
  drawn++;
  const [w, h] = SIZES[kind];
  const out = img.rects.filter(r => r.x < 0 || r.y < 0 || r.x + r.w > w || r.y + r.h > h);
  if (out.length || img.rects.length < 100) { bad++; console.log('  problem', kind, layout, palette, lang, mood, 'out of bounds:', out.length, 'rects:', img.rects.length) }
}
// the three average line styles stay inside the widget too
for (const avg of ['gutter', 'dim', 'marker']) for (const kind of ['medium', 'large']) {
  const img = UI.render(kind, { layout: 'b', palette: 'arcade', avg }, mk({ mood: 'happy' }), 'en');
  const [w, h] = SIZES[kind];
  if (img.rects.some(r => r.x < 0 || r.y < 0 || r.x + r.w > w || r.y + r.h > h)) { bad++; console.log('  problem average style', avg, kind) }
}
ok('every size, layout, palette, language and mood draws inside the widget (' + drawn + ' images)', bad === 0);
const tags = UI.render('medium', { layout: 'a', palette: 'arcade' }, Object.assign(mk({}), { pending: true }), 'en');
ok('a pending widget still draws', tags.rects.length > 100);
ok('Spanish texts only use letters the pixel font has', Object.values(UI.STRINGS.es.mood).every(t => /^[A-Z ]+$/.test(t)) && /^[A-Z ]+$/.test(UI.STRINGS.es.pet));
const a = UI.render('small', { layout: 'a', palette: 'arcade' }, mk({}), 'en').svg, b = UI.render('small', { layout: 'a', palette: 'arcade' }, mk({}), 'en').svg;
ok('drawing is deterministic', a === b);
console.log(fails ? '\n' + fails + ' FAILED' : '\nall passed'); process.exit(fails ? 1 : 0);
