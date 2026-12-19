// Builds widgets/runpet/runpet.js: the single file you paste into Scriptable.
// It joins the engine, the beast generator, the sync module and the Scriptable adapter.
// Usage: node tools/build-runpet.js
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'widgets', 'runpet');
const modules = ['runpet-engine', 'beast-generator', 'runpet-sync'];
const adapter = 'runpet-widget';

let out = '// Runpet: evolving running pet widget for Scriptable (iPhone). Garmin compatible.\n'
  + '// GENERATED FILE: do not edit. Edit the files in widgets/runpet/ and run: node tools/build-runpet.js\n'
  + '// Parameter (optional): "species,layout,palette,birth"  e.g. beast,a,arcade  or  beast,b,paper,2026-01-01\n'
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
fs.writeFileSync(path.join(dir, 'runpet.js'), out);
console.log('Written widgets/runpet/runpet.js (' + Math.round(out.length / 1024) + ' KB)');
