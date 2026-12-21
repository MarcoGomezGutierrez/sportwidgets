// Builds widgets/runpet/runpet.js: the single file you paste into Scriptable.
// It joins the engine, the beast generator, the sync module and the Scriptable adapter.
// Usage: node tools/build-runpet.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'widgets', 'runpet');
const hallOnly = process.argv.includes('--hall'); // --hall builds runpet2-hall.js (hall of fame page for Scriptable)
const v2 = process.argv.includes('--v2') || hallOnly; // node tools/build-runpet.js --v2 builds runpet2.js (procedural creatures, every sport)
const modules = hallOnly ? ['creature-gen', 'runpet-creature', 'runpet-hall'] : v2
  ? ['runpet-effort', 'runpet-icons', 'runpet-engine', 'runpet-engine2', 'creature-gen', 'runpet-creature', 'runpet-limiter', 'runpet-sync', 'runpet-sync2', 'runpet-ui']
  : ['runpet-engine', 'beast-generator', 'runpet-sync'];
const adapter = hallOnly ? 'runpet2-hall-widget' : v2 ? 'runpet2-widget' : 'runpet-widget';
const outName = hallOnly ? 'runpet2-hall.js' : v2 ? 'runpet2.js' : 'runpet.js';

let out = (hallOnly ? '// Runpet v2 hall of fame for Scriptable (iPhone): shows the pets saved by the RunPet script. Garmin compatible.\n// GENERATED FILE: do not edit. Edit the files in widgets/runpet/ and run: node tools/build-runpet.js --hall\n'
  : '// Runpet' + (v2 ? ' v2: evolving pet' : ': evolving running pet') + ' widget for Scriptable (iPhone). Garmin compatible.\n'
  + '// GENERATED FILE: do not edit. Edit the files in widgets/runpet/ and run: node tools/build-runpet.js' + (v2 ? ' --v2' : '') + '\n'
  + (v2 ? '// Parameter (optional): "layout,palette,birth"  e.g. a,arcade  or  b,paper,2026-01-01  or  a,arcade,first\n'
        : '// Parameter (optional): "species,layout,palette,birth"  e.g. beast,a,arcade  or  beast,b,paper,2026-01-01\n'))
  + 'const __modules = {};\n'
  + 'function __define(name, factory) {\n'
  + '  const module = { exports: {} };\n'
  + '  factory(module, (p) => __modules[p.replace(/^\\.\\//, "").replace(/\\.js$/, "")]);\n'
  + '  __modules[name] = module.exports;\n'
  + '}\n'
  + 'function require(p) { return __modules[p.replace(/^\\.\\//, "").replace(/\\.js$/, "")]; }\n\n';
for (const m of modules) {
  const src = fs.readFileSync(path.join(dir, m + '.js'), 'utf8').replace(/\r\n/g, '\n');
  out += '// ===== ' + m + '.js =====\n__define("' + m + '", function (module, require) {\n' + src + '\n});\n\n';
}
out += '// ===== ' + adapter + '.js =====\n' + fs.readFileSync(path.join(dir, adapter + '.js'), 'utf8').replace(/\r\n/g, '\n');
fs.writeFileSync(path.join(dir, outName), out);
console.log('Written widgets/runpet/' + outName + ' (' + Math.round(out.length / 1024) + ' KB)');
