// Draws widget design candidates from the saved checkpoint (no network, no key). Output: preview-design-<name>.svg (ignored by git).
// Usage: node design-preview.js [--checkpoint=runpet2-checkpoint.json] [--lang=es|en] [--palette=arcade|paper] [--health=0-100] [--mood=happy|...] [--xp=0-100] [--sports=1|3] [--avg=gutter|dim|marker]
//   --health / --mood override the saved pet to see other states (for example --health=45).
const fs = require('fs');
const path = require('path');
require('./svg-context.js').install();
const ui = require('./runpet-ui.js');

const arg = (n, d) => { const a = process.argv.find(x => x.startsWith('--' + n + '=')); return a ? a.split('=')[1] : d };
const cp = JSON.parse(fs.readFileSync(path.join(__dirname, arg('checkpoint', 'runpet2-checkpoint.json')), 'utf8'));
const data = JSON.parse(JSON.stringify(cp.last.res));
if (arg('health')) data.pet.health = Number(arg('health'));
if (arg('xp')) { const e = require('./runpet-engine.js'), L = data.pet.level; data.pet.xp = e.xpForLevel(L) + Number(arg('xp')) / 100 * (e.xpForLevel(L + 1) - e.xpForLevel(L)) }
if (arg('sports')) { // made-up sports per day to see the icons: --sports=1 (one each) | 3 (a busy week)
  const sets = arg('sports') === '3' ? [['run', 'strength'], ['bike', 'swim', 'mind'], ['trail'], ['run', 'bike', 'strength'], ['swim'], ['walk', 'ball'], ['run']] : [['run'], ['run'], ['strength'], ['bike'], ['swim'], ['trail'], ['run']];
  data.week.forEach((w, i) => { w.sports = sets[i] });
}
if (arg('zero')) { const w = data.week[Number(arg('zero'))]; w.km = 0; w.sports = ['mind'] } // a day without km (yoga) to see the km chart
if (arg('mood')) data.pet.mood = arg('mood');
const lang = arg('lang', 'es'), palette = arg('palette', 'arcade');
const jobs = [['small', 'a'], ['small', 'b'], ['medium', 'a'], ['medium', 'b'], ['large', 'a'], ['large', 'b'], ['small', 'c'], ['medium', 'c'], ['large', 'c']];
for (const [kind, layout] of jobs) {
  const out = path.join(__dirname, 'preview-design-' + kind + '-' + layout + '.svg');
  fs.writeFileSync(out, ui.render(kind, { layout, palette, avg: arg('avg') }, data, lang).svg);
  console.log('wrote', path.basename(out));
}
