// Draws widget design candidates from the saved checkpoint (no network, no key). Output: preview-design-<name>.svg (ignored by git).
// Usage: node design-preview.js [--checkpoint=runpet2-checkpoint.json] [--lang=es|en] [--palette=arcade|paper] [--health=0-100] [--mood=happy|...] [--xp=0-100]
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
if (arg('mood')) data.pet.mood = arg('mood');
const lang = arg('lang', 'es'), palette = arg('palette', 'arcade');
const jobs = [['small', 'a'], ['medium', 'a'], ['medium', 'b'], ['large', 'a']];
for (const [kind, layout] of jobs) {
  const out = path.join(__dirname, 'preview-design-' + kind + '-' + layout + '.svg');
  fs.writeFileSync(out, ui.render(kind, { layout, palette }, data, lang).svg);
  console.log('wrote', path.basename(out));
}
